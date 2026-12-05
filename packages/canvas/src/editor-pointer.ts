import { type BoundingBox, CAPABILITIES, type Point, type ShapeId } from "@open-draw/contracts";
import {
  absoluteBoundingBox,
  buildChildIndex,
  COMMANDS,
  type ChildIndex,
  type Command,
  type Document,
} from "@open-draw/document";
import type { CanvasController } from "./create-canvas";
import { CANVAS_EVENTS } from "./events";
import { GESTURE_KINDS, type GestureKind } from "./gestures";
import {
  constrainLineAngle45,
  constrainPointSquare,
  constrainResizePoint,
  normalizeBox,
  rotatePointAround,
  unionBoxes,
} from "./geometry";
import { HANDLES } from "./handles";
import { pickHandle, pickRotateHandle } from "./hit-test";
import { STATES } from "./states";
import { TOOLS, type ToolId } from "./tools";
import {
  type ActiveGesture,
  type NestingMode,
  commitDragGesture,
  commitDrawGesture,
  commitResizeGesture,
} from "./editor-gestures";
import { resolveHandleCursor, resolveToolCursor } from "./cursor";
import {
  addTouchPointer,
  createTouchTracker,
  removeTouchPointer,
  updateTouchPointer,
} from "./touch-gesture";

import { cameraToViewportBox } from "./camera";
import type { SnapConfig } from "./editor-types";
import type { Editor } from "./editor-types";
import type { CustomToolDefinition } from "./plugin";
import { resolvePointerSnap } from "./snap-solver";

export const DRAG_THRESHOLD_PX = 3;

export interface PointerBindingContext {
  readonly svg: SVGSVGElement;
  readonly canvas: CanvasController;
  readonly getDoc: () => Document;
  readonly getTool: () => ToolId;
  readonly setTool: (tool: ToolId) => void;
  readonly getSpacePressed: () => boolean;
  readonly execute: (commands: readonly Command[]) => void;
  readonly render: () => void;
  readonly renderDocument?: ((force?: boolean) => void) | undefined;
  readonly getGesture: () => ActiveGesture | null;
  readonly setGesture: (g: ActiveGesture | null) => void;
  readonly setLastWorld: (p: Point) => void;
  readonly nestingMode?: NestingMode | undefined;
  readonly nextShapeId: (doc?: Document) => ShapeId;
  readonly onDoubleClick?: ((shapeId: ShapeId) => void) | undefined;
  readonly snapConfig?: SnapConfig | boolean | undefined;
  readonly aspectConstraintKey?: "shift" | "ctrl" | undefined;
  readonly getCustomTool?: ((toolId: ToolId) => CustomToolDefinition | undefined) | undefined;
  readonly getEditor?: (() => Editor) | undefined;
  readonly interceptPointerDown?:
    | ((
        event: PointerEvent,
        context: {
          readonly world: Point;
          readonly screen: Point;
          readonly canvas: CanvasController;
          readonly doc: Document;
        },
      ) => boolean | void)
    | undefined;
  readonly onError?: ((error: unknown) => void) | undefined;
}

export function attachPointerListeners(
  ctx: PointerBindingContext,
  signal?: AbortSignal,
): () => void {
  const {
    svg,
    canvas,
    getDoc,
    getTool,
    setTool,
    getSpacePressed,
    execute,
    render,
    getGesture,
    setGesture,
    setLastWorld,
  } = ctx;

  let lastScreen: Point = { x: 0, y: 0 };
  let lastDownTime = 0;
  let lastDownPos: Point = { x: 0, y: 0 };
  let hasPassedDragThreshold = false;
  let cachedRect: DOMRect | { left: number; top: number; width: number; height: number } | null =
    null;
  let cachedChildIndex: ChildIndex | null = null;
  let touchTracker = createTouchTracker();
  let activeCustomToolId: ToolId | null = null;

  function computeRotationAngle(
    box: BoundingBox,
    startWorld: Point,
    currWorld: Point,
    initialRotation: number,
    constrain: boolean,
  ): number {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const startAngle = Math.atan2(startWorld.y - cy, startWorld.x - cx);
    const currAngle = Math.atan2(currWorld.y - cy, currWorld.x - cx);
    const deltaDeg = ((currAngle - startAngle) * 180) / Math.PI;
    const rawDeg = initialRotation + deltaDeg;
    return constrain ? Math.round(rawDeg / 15) * 15 : rawDeg;
  }

  function toLocalResizePoint(doc: Document, g: ActiveGesture, worldPoint: Point): Point {
    if (g.kind !== GESTURE_KINDS.resize || g.shapeIds.length !== 1 || g.originalBox === null) {
      return worldPoint;
    }
    const shape = doc.shapes[g.shapeIds[0]!];
    const rotation = shape?.rotation ?? 0;
    if (rotation === 0) return worldPoint;
    return rotatePointAround(
      worldPoint,
      {
        x: g.originalBox.x + g.originalBox.width / 2,
        y: g.originalBox.y + g.originalBox.height / 2,
      },
      -rotation,
    );
  }

  function isSnapDisabledForEvent(event: PointerEvent): boolean {
    return (
      event.altKey ||
      ctx.snapConfig === false ||
      (typeof ctx.snapConfig === "object" && ctx.snapConfig.enabled === false)
    );
  }

  function resolveConstrainedWorld(
    event: PointerEvent,
    gesture: ActiveGesture,
    baseWorld: Point,
    tool: ToolId,
  ): Point {
    const active = ctx.aspectConstraintKey === "ctrl" ? event.ctrlKey : event.shiftKey;
    if (!active) return baseWorld;
    if (gesture.kind === GESTURE_KINDS.draw) {
      if (tool === TOOLS.drawLine) {
        return constrainLineAngle45(gesture.startWorld, baseWorld);
      }
      if (tool !== TOOLS.drawPenPath && tool !== TOOLS.drawText) {
        return constrainPointSquare(gesture.startWorld, baseWorld);
      }
    }
    if (
      gesture.kind === GESTURE_KINDS.resize &&
      gesture.originalBox !== null &&
      gesture.handleId !== null
    ) {
      return constrainResizePoint(gesture.originalBox, gesture.handleId, baseWorld);
    }
    return baseWorld;
  }

  function computeSnapForPointer(
    mode: "move" | "resize" | "draw",
    rawWorld: Point,
    originalBox: BoundingBox | null,
    startWorld: Point,
    handleId: ActiveGesture["handleId"],
    shapeIds: readonly ShapeId[],
  ) {
    const rect = cachedRect ?? svg.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : 1000;
    const height = rect.height > 0 ? rect.height : 800;
    const viewportBox = cameraToViewportBox(canvas.getCamera(), width, height, 64);
    const thresholdPx =
      typeof ctx.snapConfig === "object" && ctx.snapConfig.thresholdPx !== undefined
        ? ctx.snapConfig.thresholdPx
        : undefined;
    const snapToShapes =
      typeof ctx.snapConfig === "object" && ctx.snapConfig.shapes !== undefined
        ? ctx.snapConfig.shapes
        : undefined;
    const gridCfg = typeof ctx.snapConfig === "object" ? ctx.snapConfig.grid : undefined;
    const gridSize =
      gridCfg === true
        ? 16
        : typeof gridCfg === "object" && gridCfg.enabled !== false
          ? (gridCfg.size ?? 16)
          : undefined;
    const priority = typeof ctx.snapConfig === "object" ? ctx.snapConfig.priority : undefined;
    const currentDoc = getDoc();
    return resolvePointerSnap({
      mode,
      rawWorld,
      originalBox,
      startWorld,
      handleId,
      movingShapeIds: shapeIds,
      doc: currentDoc,
      spatialIndex: canvas.getSpatialIndex(currentDoc),
      viewportBox,
      zoom: canvas.getCamera().zoom,
      thresholdPx,
      snapToShapes,
      gridSize,
      priority,
      childIndex: cachedChildIndex ?? undefined,
    });
  }

  function screenPoint(event: MouseEvent | PointerEvent | WheelEvent): Point {
    const rect = cachedRect ?? svg.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    try {
      svg.focus();
    } catch {
      // Environments without focus support
    }
    cachedRect = svg.getBoundingClientRect();
    const doc = getDoc();
    cachedChildIndex = buildChildIndex(doc);
    const tool = getTool();
    const screen = screenPoint(event);
    const world = canvas.screenToWorld(screen);

    if (event.pointerType === "touch") {
      touchTracker = addTouchPointer(touchTracker, event.pointerId, screen);
      if (touchTracker.pointers.size === 2) {
        if (getGesture() !== null || canvas.getMachineState().stateId !== STATES.idle) {
          canvas.dispatch({ type: CANVAS_EVENTS.pointerCancel });
          setGesture(null);
          hasPassedDragThreshold = false;
          render();
        }
        return;
      }
      if (touchTracker.pointers.size > 2) {
        return;
      }
    }

    const currentGesture = getGesture();
    if (currentGesture !== null && currentGesture.pointerId !== event.pointerId) {
      return;
    }

    if (ctx.interceptPointerDown?.(event, { world, screen, canvas, doc })) {
      return;
    }

    const customTool = ctx.getCustomTool?.(tool);
    if (customTool && event.button === 0 && !getSpacePressed() && ctx.getEditor) {
      if (
        customTool.onPointerDown?.(event, {
          world,
          screen,
          canvas,
          doc,
          editor: ctx.getEditor(),
        })
      ) {
        activeCustomToolId = tool;
        return;
      }
    }

    const now = Date.now();
    const dt = now - lastDownTime;
    const dist = Math.hypot(screen.x - lastDownPos.x, screen.y - lastDownPos.y);
    const isDoubleClick = event.detail >= 2 || (dt > 0 && dt <= 350 && dist <= 6);
    lastDownTime = now;
    lastDownPos = screen;

    const selectedIds = canvas.getSelectedIds();
    const selectedId = canvas.getSelectedId();

    let handle = null;
    let rotateHandleHit = false;
    let initialRotation = 0;
    let originalBox: BoundingBox | null = null;
    if (selectedIds.length === 1) {
      const shape = doc.shapes[selectedIds[0]!];
      if (shape !== undefined) {
        originalBox = absoluteBoundingBox(doc, shape);
        if (
          canvas.hasCapability(shape.kind, CAPABILITIES.rotatable) &&
          pickRotateHandle(canvas.getCamera(), originalBox, screen, shape.rotation ?? 0)
        ) {
          rotateHandleHit = true;
          initialRotation = shape.rotation ?? 0;
          handle = HANDLES.n;
        } else if (canvas.hasCapability(shape.kind, CAPABILITIES.resizable)) {
          handle = pickHandle(canvas.getCamera(), originalBox, screen, shape.rotation ?? 0);
        }
      }
    } else if (selectedIds.length > 1) {
      const allResizable = selectedIds.every((id) => {
        const s = doc.shapes[id];
        return s !== undefined && canvas.hasCapability(s.kind, CAPABILITIES.resizable);
      });
      if (allResizable) {
        const boxes: BoundingBox[] = [];
        for (const id of selectedIds) {
          const s = doc.shapes[id];
          if (s !== undefined) {
            boxes.push(absoluteBoundingBox(doc, s));
          }
        }
        originalBox = unionBoxes(boxes);
        if (originalBox !== null) {
          handle = canvas.pickHandle(originalBox, screen);
        }
      }
    }

    const panRequested = event.button === 1 || getSpacePressed();
    const rawHit = panRequested ? null : canvas.pickShape(doc, world);
    const hit =
      rawHit !== null && tool === TOOLS.select
        ? event.metaKey || event.ctrlKey
          ? rawHit
          : canvas.resolveSelectionDrillDown(doc, rawHit, isDoubleClick)
        : rawHit;

    canvas.dispatch({
      type: CANVAS_EVENTS.pointerDown,
      screenPoint: screen,
      worldPoint: world,
      hit,
      handle,
      selectedShapeId: selectedId,
      tool,
      panRequested,
    });

    if (handle === null && tool === TOOLS.select && !panRequested) {
      if (event.shiftKey && hit !== null) {
        canvas.toggleSelection(hit);
      } else if (hit !== null) {
        if (!canvas.isSelected(hit)) canvas.select(hit);
      } else if (!event.shiftKey) {
        canvas.clearSelection();
      }
    }

    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      // In non-DOM or unsupported test environments
    }

    const state = canvas.getMachineState();
    let kind: GestureKind =
      state.stateId === STATES.panning
        ? GESTURE_KINDS.pan
        : state.stateId === STATES.drawingShape
          ? GESTURE_KINDS.draw
          : state.stateId === STATES.pointingHandle
            ? rotateHandleHit
              ? GESTURE_KINDS.rotate
              : GESTURE_KINDS.resize
            : state.stateId === STATES.pointingShape
              ? GESTURE_KINDS.move
              : state.stateId === STATES.selecting
                ? GESTURE_KINDS.select
                : GESTURE_KINDS.press;

    let shapeIds: readonly ShapeId[] = [];
    if (state.stateId === STATES.pointingShape && state.activeShapeId !== null) {
      const candidateIds = canvas.isSelected(state.activeShapeId)
        ? canvas.getSelectedIds()
        : [state.activeShapeId];
      shapeIds = candidateIds.filter((id) => {
        const s = doc.shapes[id];
        return s !== undefined && canvas.hasCapability(s.kind, CAPABILITIES.movable);
      });
      if (shapeIds.length === 0) {
        kind = GESTURE_KINDS.press;
      }
    } else if (state.stateId === STATES.pointingHandle) {
      shapeIds = selectedIds;
    }

    if (originalBox === null && shapeIds.length > 0) {
      if (shapeIds.length === 1) {
        const s = doc.shapes[shapeIds[0]!];
        if (s !== undefined) {
          originalBox = absoluteBoundingBox(doc, s);
        }
      } else {
        const boxes: BoundingBox[] = [];
        for (const id of shapeIds) {
          const s = doc.shapes[id];
          if (s !== undefined) {
            boxes.push(absoluteBoundingBox(doc, s));
          }
        }
        originalBox = unionBoxes(boxes);
      }
    }

    let effectiveStartWorld = world;
    let initialSnapGuides = undefined;
    if (
      kind === GESTURE_KINDS.draw &&
      tool !== TOOLS.drawPenPath &&
      !isSnapDisabledForEvent(event)
    ) {
      const snapRes = computeSnapForPointer("draw", world, null, world, null, []);
      effectiveStartWorld = snapRes.snappedWorld;
      initialSnapGuides = snapRes.guides;
    }

    setGesture({
      pointerId: event.pointerId,
      kind,
      startScreen: screen,
      startWorld: effectiveStartWorld,
      shapeIds,
      handleId: state.activeHandleId,
      originalBox,
      parentHit: hit,
      targetShapeId: selectedId,
      points: [effectiveStartWorld],
      ...(rotateHandleHit ? { initialRotation, currentRotation: initialRotation } : {}),
      ...(initialSnapGuides !== undefined ? { snapGuides: initialSnapGuides } : {}),
    });
    hasPassedDragThreshold = false;
    lastScreen = screen;
    setLastWorld(effectiveStartWorld);
    render();
  }

  function onPointerMove(event: PointerEvent): void {
    const screen = screenPoint(event);
    if (activeCustomToolId !== null && ctx.getEditor) {
      const customTool = ctx.getCustomTool?.(activeCustomToolId);
      const world = canvas.screenToWorld(screen);
      if (
        customTool?.onPointerMove?.(event, {
          world,
          screen,
          canvas,
          doc: getDoc(),
          editor: ctx.getEditor(),
        })
      ) {
        return;
      }
    }
    if (event.pointerType === "touch") {
      if (touchTracker.pointers.size === 2 && touchTracker.pointers.has(event.pointerId)) {
        const res = updateTouchPointer(touchTracker, event.pointerId, screen);
        touchTracker = res.tracker;
        if (res.pinchDelta !== null) {
          canvas.panBy(res.pinchDelta.panDelta);
          canvas.zoomAt(res.pinchDelta.center, res.pinchDelta.zoomFactor);
        }
        return;
      }
      if (touchTracker.pointers.size > 2) {
        return;
      }
    }

    const gesture = getGesture();
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    const world = canvas.screenToWorld(screen);

    if (!hasPassedDragThreshold) {
      const dist = Math.hypot(screen.x - gesture.startScreen.x, screen.y - gesture.startScreen.y);
      if (dist >= DRAG_THRESHOLD_PX) {
        hasPassedDragThreshold = true;
      } else {
        lastScreen = screen;
        setLastWorld(world);
        return;
      }
    }

    canvas.dispatch({
      type: CANVAS_EVENTS.pointerMove,
      screenPoint: screen,
      worldPoint: world,
    });

    if (gesture.kind === GESTURE_KINDS.pan) {
      svg.style.cursor = "grabbing";
    } else if (gesture.kind === GESTURE_KINDS.move) {
      svg.style.cursor = "move";
    } else if (gesture.kind === GESTURE_KINDS.resize && gesture.handleId) {
      svg.style.cursor = resolveHandleCursor(gesture.handleId);
    }

    const state = canvas.getMachineState();
    if (state.stateId === STATES.panning) {
      canvas.panBy({ x: screen.x - lastScreen.x, y: screen.y - lastScreen.y });
    }

    let effectiveWorld = world;
    let snapGuides = gesture.snapGuides ?? [];

    const isSnapDisabled = isSnapDisabledForEvent(event);

    const isSnappableGesture =
      gesture.kind === GESTURE_KINDS.move ||
      gesture.kind === GESTURE_KINDS.resize ||
      (gesture.kind === GESTURE_KINDS.draw && getTool() !== TOOLS.drawPenPath);

    if (!isSnapDisabled && isSnappableGesture) {
      const mode =
        gesture.kind === GESTURE_KINDS.resize
          ? "resize"
          : gesture.kind === GESTURE_KINDS.draw
            ? "draw"
            : "move";
      const snapRes = computeSnapForPointer(
        mode,
        world,
        gesture.originalBox,
        gesture.startWorld,
        gesture.handleId,
        gesture.shapeIds,
      );
      effectiveWorld = snapRes.snappedWorld;
      snapGuides = snapRes.guides;
    } else if (isSnapDisabled && snapGuides.length > 0) {
      snapGuides = [];
    }

    effectiveWorld = resolveConstrainedWorld(event, gesture, effectiveWorld, getTool());
    if (gesture.kind === GESTURE_KINDS.resize) {
      effectiveWorld = toLocalResizePoint(getDoc(), gesture, effectiveWorld);
    }

    let nextRotation = gesture.currentRotation;
    if (gesture.kind === GESTURE_KINDS.rotate && gesture.originalBox !== null) {
      const constraintActive = ctx.aspectConstraintKey === "ctrl" ? event.ctrlKey : event.shiftKey;
      nextRotation = computeRotationAngle(
        gesture.originalBox,
        gesture.startWorld,
        world,
        gesture.initialRotation ?? 0,
        constraintActive,
      );
    }

    setGesture({
      ...gesture,
      snapGuides,
      snappedWorld: effectiveWorld,
      ...(nextRotation !== undefined ? { currentRotation: nextRotation } : {}),
      ...(gesture.kind === GESTURE_KINDS.draw && getTool() === TOOLS.drawPenPath
        ? { points: [...gesture.points, world] }
        : {}),
    });
    lastScreen = screen;
    setLastWorld(effectiveWorld);
    render();
  }

  function onPointerUp(event: PointerEvent): void {
    if (activeCustomToolId !== null && ctx.getEditor) {
      const customTool = ctx.getCustomTool?.(activeCustomToolId);
      activeCustomToolId = null;
      const screen = screenPoint(event);
      const world = canvas.screenToWorld(screen);
      if (
        customTool?.onPointerUp?.(event, {
          world,
          screen,
          canvas,
          doc: getDoc(),
          editor: ctx.getEditor(),
        })
      ) {
        return;
      }
    }
    const wasPinching = touchTracker.pointers.size >= 2;
    if (event.pointerType === "touch") {
      touchTracker = removeTouchPointer(touchTracker, event.pointerId);
    }
    try {
      if (typeof svg.hasPointerCapture === "function" && svg.hasPointerCapture(event.pointerId)) {
        svg.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Environments without pointer capture support
    }

    if (wasPinching) {
      setGesture(null);
      hasPassedDragThreshold = false;
      cachedRect = null;
      cachedChildIndex = null;
      svg.style.cursor = resolveToolCursor(getTool(), getSpacePressed());
      render();
      return;
    }

    const gesture = getGesture();
    if (gesture === null || gesture.pointerId !== event.pointerId) return;
    const doc = getDoc();
    const tool = getTool();
    const screen = screenPoint(event);
    const world = canvas.screenToWorld(screen);
    const before = canvas.getMachineState().stateId;
    const isSnappableGesture =
      gesture.kind === GESTURE_KINDS.move ||
      gesture.kind === GESTURE_KINDS.resize ||
      (gesture.kind === GESTURE_KINDS.draw && tool !== TOOLS.drawPenPath);
    let commitWorld = world;
    if (hasPassedDragThreshold && isSnappableGesture && !isSnapDisabledForEvent(event)) {
      const mode =
        gesture.kind === GESTURE_KINDS.resize
          ? "resize"
          : gesture.kind === GESTURE_KINDS.draw
            ? "draw"
            : "move";
      commitWorld = computeSnapForPointer(
        mode,
        world,
        gesture.originalBox,
        gesture.startWorld,
        gesture.handleId,
        gesture.shapeIds,
      ).snappedWorld;
    }
    if (hasPassedDragThreshold) {
      commitWorld = resolveConstrainedWorld(event, gesture, commitWorld, tool);
    }

    canvas.dispatch({
      type: CANVAS_EVENTS.pointerUp,
      screenPoint: screen,
      worldPoint: commitWorld,
    });

    try {
      if (hasPassedDragThreshold) {
        if (
          gesture.kind === GESTURE_KINDS.rotate &&
          gesture.originalBox !== null &&
          gesture.shapeIds.length === 1
        ) {
          const constraintActive =
            ctx.aspectConstraintKey === "ctrl" ? event.ctrlKey : event.shiftKey;
          const finalDeg = computeRotationAngle(
            gesture.originalBox,
            gesture.startWorld,
            world,
            gesture.initialRotation ?? 0,
            constraintActive,
          );
          execute([
            {
              type: COMMANDS.setShapeRotation,
              id: gesture.shapeIds[0]!,
              rotation: finalDeg,
            },
          ]);
        } else if (before === STATES.draggingShape && gesture.shapeIds.length > 0) {
          commitDragGesture(doc, gesture, commitWorld, execute, ctx.nestingMode, (kind) =>
            canvas.hasCapability(kind, CAPABILITIES.container),
          );
        } else if (before === STATES.resizingShape) {
          commitResizeGesture(
            doc,
            canvas,
            gesture,
            toLocalResizePoint(doc, gesture, commitWorld),
            execute,
          );
        } else if (before === STATES.drawingShape) {
          commitDrawGesture(
            doc,
            canvas,
            gesture,
            commitWorld,
            tool,
            execute,
            ctx.nestingMode,
            ctx.nextShapeId,
          );
          setTool(TOOLS.select);
        } else if (before === STATES.selecting || gesture.kind === GESTURE_KINDS.select) {
          const marqueeBox = normalizeBox(gesture.startWorld, world);
          if (marqueeBox.width > 2 || marqueeBox.height > 2) {
            const picked = canvas.pickShapesInBox(doc, marqueeBox);
            if (event.shiftKey) {
              canvas.selectMany(Array.from(new Set([...canvas.getSelectedIds(), ...picked])));
            } else {
              canvas.selectMany(picked);
            }
          } else if (!event.shiftKey) {
            canvas.clearSelection();
          }
        }
      } else {
        if (before === STATES.drawingShape && tool === TOOLS.drawText) {
          commitDrawGesture(
            doc,
            canvas,
            gesture,
            world,
            tool,
            execute,
            ctx.nestingMode,
            ctx.nextShapeId,
          );
          setTool(TOOLS.select);
        } else if (before === STATES.idle && gesture.kind === GESTURE_KINDS.press) {
          canvas.clearSelection();
        }
      }
    } catch (err) {
      ctx.onError?.(err);
    }

    setGesture(null);
    hasPassedDragThreshold = false;
    cachedRect = null;
    cachedChildIndex = null;
    svg.style.cursor = resolveToolCursor(tool, getSpacePressed());
    render();
  }

  function onPointerCancel(event?: PointerEvent): void {
    const wasPinching = touchTracker.pointers.size >= 2;
    const gesture = getGesture();
    if (event !== undefined && event.pointerId !== undefined) {
      touchTracker = removeTouchPointer(touchTracker, event.pointerId);
      try {
        if (typeof svg.hasPointerCapture === "function" && svg.hasPointerCapture(event.pointerId)) {
          svg.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Environments without pointer capture support
      }
      if (wasPinching) {
        touchTracker = createTouchTracker();
        setGesture(null);
        hasPassedDragThreshold = false;
        cachedRect = null;
        cachedChildIndex = null;
        svg.style.cursor = resolveToolCursor(getTool(), getSpacePressed());
        ctx.renderDocument?.(true);
        render();
        return;
      }
      if (gesture !== null && gesture.pointerId !== event.pointerId) {
        return;
      }
    } else {
      touchTracker = createTouchTracker();
    }

    if (wasPinching) {
      touchTracker = createTouchTracker();
      setGesture(null);
      hasPassedDragThreshold = false;
      cachedRect = null;
      cachedChildIndex = null;
      svg.style.cursor = resolveToolCursor(getTool(), getSpacePressed());
      ctx.renderDocument?.(true);
      render();
      return;
    }

    if (getGesture() !== null || canvas.getMachineState().stateId !== STATES.idle) {
      canvas.dispatch({ type: CANVAS_EVENTS.pointerCancel });
      setGesture(null);
      hasPassedDragThreshold = false;
      cachedRect = null;
      cachedChildIndex = null;
      svg.style.cursor = resolveToolCursor(getTool(), getSpacePressed());
      render();
    }
  }

  function onBlur(): void {
    onPointerCancel();
  }

  function onVisibilityChange(): void {
    if (typeof document !== "undefined" && document.hidden) {
      onPointerCancel();
    }
  }

  function onDoubleClick(event: MouseEvent): void {
    if (event.button !== undefined && event.button !== 0) return;
    const screen = screenPoint(event);
    const world = canvas.screenToWorld(screen);
    const rawHit = canvas.pickShape(getDoc(), world);
    if (rawHit === null) return;
    const hit = canvas.resolveSelectionDrillDown(getDoc(), rawHit, true);
    if (hit !== null && ctx.onDoubleClick !== undefined) {
      ctx.onDoubleClick(hit);
    }
  }

  const safePointerDown = (event: PointerEvent): void => {
    try {
      onPointerDown(event);
    } catch (err) {
      ctx.onError?.(err);
    }
  };
  const safePointerMove = (event: PointerEvent): void => {
    try {
      onPointerMove(event);
    } catch (err) {
      ctx.onError?.(err);
    }
  };
  const safePointerUp = (event: PointerEvent): void => {
    try {
      onPointerUp(event);
    } catch (err) {
      ctx.onError?.(err);
    }
  };
  const safePointerCancel = (event: PointerEvent): void => {
    try {
      onPointerCancel(event);
    } catch (err) {
      ctx.onError?.(err);
    }
  };
  const safeDoubleClick = (event: MouseEvent): void => {
    try {
      onDoubleClick(event);
    } catch (err) {
      ctx.onError?.(err);
    }
  };

  const listenerOpts: AddEventListenerOptions | undefined = signal ? { signal } : undefined;
  svg.addEventListener("pointerdown", safePointerDown, listenerOpts);
  svg.addEventListener("pointermove", safePointerMove, listenerOpts);
  svg.addEventListener("pointerup", safePointerUp, listenerOpts);
  svg.addEventListener("pointercancel", safePointerCancel, listenerOpts);
  svg.addEventListener("lostpointercapture", safePointerCancel, listenerOpts);
  svg.addEventListener("dblclick", safeDoubleClick, listenerOpts);
  if (typeof window !== "undefined") {
    window.addEventListener("blur", onBlur, listenerOpts);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onVisibilityChange, listenerOpts);
  }

  return () => {
    svg.removeEventListener("pointerdown", safePointerDown);
    svg.removeEventListener("pointermove", safePointerMove);
    svg.removeEventListener("pointerup", safePointerUp);
    svg.removeEventListener("pointercancel", safePointerCancel);
    svg.removeEventListener("lostpointercapture", safePointerCancel);
    svg.removeEventListener("dblclick", safeDoubleClick);
    if (typeof window !== "undefined") {
      window.removeEventListener("blur", onBlur);
    }
    if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}
