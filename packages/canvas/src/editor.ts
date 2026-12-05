// Batteries-included standalone canvas editor.
// Mounts an interactive SVG drawing canvas into any DOM container with zero framework dependencies.
import {
  isRootId,
  SHAPE_KINDS,
  type BoundingBox,
  type CustomShapeKind,
  type PluginId,
  type Point,
  type ShapeId,
} from "@open-draw/contracts";
import {
  absoluteBoundingBox,
  applyTransaction,
  COMMANDS,
  createDocument,
  createTransaction,
  EMPTY_HISTORY,
  isCustomShape,
  parseDocument,
  recordHistory,
  redo,
  REORDER_OPERATIONS,
  serializeDocument,
  undo,
  type Command,
  type Document,
  type HistoryState,
  type Shape,
  type UndoRedoResult,
} from "@open-draw/document";
import {
  documentToSvg,
  escapeXml,
  renderSingleShapeSvg,
  type ShapeSvgRenderer,
} from "@open-draw/renderer-svg";
import { cameraToViewportBox, DEFAULT_CAMERA } from "./camera";
import { createCanvas } from "./create-canvas";
import { querySpatialIndexBox } from "./spatial/spatial-index";
import { CONTROLLER_EVENTS } from "./events";
import { CanvasError } from "./errors";
import { TOOLS, type ToolId } from "./tools";
import { type ActiveGesture, createShapeIdGenerator } from "./editor-gestures";
import { computeEditorOverlays } from "./editor-overlays";
import { attachPointerListeners } from "./editor-pointer";
import { attachKeyboardListeners } from "./editor-keyboard";
import { exportDocumentToSvg } from "./editor-export";
import { mountInlineTextEditor, type InlineTextEditorHandle } from "./inline-text-editor";
import { mountToolbarDom, resolveToolbarItems, type ToolbarDomHandle } from "./editor-toolbar";
import {
  buildAlignCommands,
  buildDistributeCommands,
  type DistributeAxis,
  type ShapeAlignment,
} from "./editor-layout";
import { resolveToolCursor } from "./cursor";
import { renderGridToSvg } from "./snap-solver";
import {
  createDefaultCustomShape,
  validateCustomShapeExtension,
  type CustomShapeCreateOptions,
  type CustomShapeExtension,
} from "./extension";
import type {
  Editor,
  EditorOptions,
  EditorOverlayContext,
  SetDocumentOptions,
} from "./editor-types";
import type {
  CanvasPlugin,
  CustomToolDefinition,
  PluginShortcut,
  ToolbarItemDescriptor,
} from "./plugin";

export type {
  Editor,
  EditorOptions,
  EditorOverlayContext,
  SetDocumentOptions,
} from "./editor-types";

function isPropertyMutationCommand(cmd: Command): boolean {
  return (
    cmd.type === COMMANDS.setShapeStyle ||
    cmd.type === COMMANDS.setShapeLabel ||
    cmd.type === COMMANDS.setShapeContent ||
    cmd.type === COMMANDS.setShapePluginData
  );
}

function isStructuralMutationCommand(cmd: Command): boolean {
  return (
    cmd.type === COMMANDS.createShape ||
    cmd.type === COMMANDS.deleteShape ||
    cmd.type === COMMANDS.reparentShape ||
    cmd.type === COMMANDS.duplicateShapes ||
    cmd.type === COMMANDS.reorderShapes
  );
}

export function createEditor(container: HTMLElement, options: EditorOptions = {}): Editor {
  const canvas = createCanvas({
    ...options.canvasOptions,
    ...(options.instanceId !== undefined ? { instanceId: options.instanceId } : {}),
  });
  let doc = options.document ?? createDocument([]);
  const idSequence = createShapeIdGenerator(doc, canvas.getInstanceId());
  let history: HistoryState = EMPTY_HISTORY;
  let activeTool: ToolId = options.tool ?? TOOLS.select;
  let gesture: ActiveGesture | null = null;
  let lastWorld: Point = { x: 0, y: 0 };
  let spacePressed = false;
  let isDestroyed = false;
  let activeTextEditor: InlineTextEditorHandle | null = null;
  let toolbarDom: ToolbarDomHandle | null = null;
  const abortController = typeof AbortController !== "undefined" ? new AbortController() : null;
  const abortSignal = abortController?.signal;

  const defaultOnError = (err: unknown): void => {
    console.error("[OpenDraw]", err);
  };
  const handleError = options.onError ?? defaultOnError;

  const customShapeRegistry: Record<string, CustomShapeExtension> = Object.create(null);
  const customToolRegistry: Record<string, CustomToolDefinition> = Object.create(null);
  const pluginShortcuts: PluginShortcut[] = [];
  const pluginOverlayRenderers: Array<(context: EditorOverlayContext) => readonly string[]> = [];
  const pluginToolbarItems: ToolbarItemDescriptor[] = [];
  const pluginTeardowns: Array<() => void> = [];
  const activeCustomRenderers: Record<string, ShapeSvgRenderer> = {
    ...(options.customRenderers ?? {}),
  };

  function validateAndHydrateDocument(targetDoc: Document): Document {
    let modified = false;
    const shapes: Shape[] = [];
    for (const shape of Object.values(targetDoc.shapes)) {
      if (isRootId(shape.id)) continue;
      const ext = customShapeRegistry[shape.kind];
      if (ext) {
        let current = shape;
        if (ext.deserialize && isCustomShape(shape) && shape.customData !== undefined) {
          current = ext.deserialize(shape.customData, shape);
          modified = true;
        }
        if (ext.validate) {
          ext.validate(current);
        }
        shapes.push(current);
      } else {
        shapes.push(shape);
      }
    }
    return modified ? createDocument(shapes) : targetDoc;
  }

  function registerCustomShape(extension: CustomShapeExtension): void {
    validateCustomShapeExtension(extension);
    canvas.registerShapeKind({
      kind: extension.kind,
      capabilities: extension.capabilities,
      ...(extension.hitTest !== undefined ? { hitTest: extension.hitTest } : {}),
    });
    activeCustomRenderers[extension.kind] = extension.render;
    customShapeRegistry[extension.kind] = extension;
    const hasAnyInstances = Object.values(doc.shapes).some((s) => s.kind === extension.kind);
    if (hasAnyInstances) {
      doc = validateAndHydrateDocument(doc);
      renderDocument(true);
    }
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("tabindex", "0");
  svg.setAttribute("role", "region");
  svg.setAttribute("aria-label", "Drawing canvas");
  svg.style.cssText = "display:block;user-select:none;touch-action:none;overflow:hidden;";

  const viewport = document.createElementNS("http://www.w3.org/2000/svg", "g");
  viewport.setAttribute("class", "od-scene-viewport");
  const gridScene = document.createElementNS("http://www.w3.org/2000/svg", "g");
  gridScene.setAttribute("class", "od-grid-scene");
  const docScene = document.createElementNS("http://www.w3.org/2000/svg", "g");
  docScene.setAttribute("class", "od-document-scene");
  const overlayScene = document.createElementNS("http://www.w3.org/2000/svg", "g");
  overlayScene.setAttribute("class", "od-overlay-scene");

  viewport.appendChild(gridScene);
  viewport.appendChild(docScene);
  viewport.appendChild(overlayScene);
  svg.appendChild(viewport);
  container.appendChild(svg);

  function reconcileSelection(): void {
    const current = canvas.getSelectedIds();
    const surviving = current.filter((id) => doc.shapes[id] !== undefined);
    if (surviving.length !== current.length) {
      if (surviving.length === 0) {
        canvas.clearSelection();
      } else {
        canvas.selectMany(surviving);
      }
    }
  }

  function updateCameraTransform(): void {
    const cam = canvas.getCamera();
    viewport.setAttribute(
      "transform",
      `translate(${-cam.x * cam.zoom} ${-cam.y * cam.zoom}) scale(${cam.zoom})`,
    );
  }

  let renderedDoc: Document | null = null;
  let renderedVisibleIds: ReadonlySet<ShapeId> | undefined = undefined;

  function setsEqual(
    a: ReadonlySet<ShapeId> | undefined,
    b: ReadonlySet<ShapeId> | undefined,
  ): boolean {
    if (a === undefined && b === undefined) return true;
    if (a === undefined || b === undefined) return false;
    if (a.size !== b.size) return false;
    for (const item of a) {
      if (!b.has(item)) return false;
    }
    return true;
  }

  function renderDocument(force?: boolean, incrementalShapeIds?: ReadonlySet<ShapeId>): void {
    if (isDestroyed) return;
    const cam = canvas.getCamera();
    let visibleShapeIds: ReadonlySet<ShapeId> | undefined;

    const hasZeroContainer =
      typeof container.clientWidth === "number" &&
      typeof container.clientHeight === "number" &&
      (container.clientWidth === 0 || container.clientHeight === 0);

    const rect = hasZeroContainer ? { width: 0, height: 0 } : svg.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : container.clientWidth;
    const height = rect.height > 0 ? rect.height : container.clientHeight;
    if (width > 0 && height > 0) {
      const spatialIndex = canvas.getSpatialIndex(doc);
      const viewportBox = cameraToViewportBox(cam, width, height, 128);
      const hits = querySpatialIndexBox(spatialIndex, viewportBox);
      const set = new Set(hits.map((h) => h.id));
      for (const id of canvas.getSelectedIds()) {
        set.add(id);
      }
      visibleShapeIds = set;
    } else {
      visibleShapeIds = new Set();
    }

    if (!force && doc === renderedDoc && setsEqual(renderedVisibleIds, visibleShapeIds)) {
      return;
    }

    const renderOpts = {
      customRenderers: activeCustomRenderers,
      instanceId: options.instanceId ?? canvas.getInstanceId(),
      visibleShapeIds,
      wrapShapeId: true,
      onFallback: (evt: { shapeId: ShapeId; kind: string }) => {
        options.onFallback?.(`Fallback render: ${evt.shapeId} (${evt.kind})`);
      },
    };

    if (
      !force &&
      incrementalShapeIds !== undefined &&
      incrementalShapeIds.size > 0 &&
      renderedDoc !== null &&
      setsEqual(renderedVisibleIds, visibleShapeIds) &&
      typeof docScene.querySelector === "function"
    ) {
      let domPatched = true;
      for (const id of incrementalShapeIds) {
        const shape = doc.shapes[id];
        const prevShape = renderedDoc.shapes[id];
        if (!shape || !prevShape || shape.parentId !== prevShape.parentId) {
          domPatched = false;
          break;
        }
        const targetEl = docScene.querySelector(`[data-shape-id="${escapeXml(id)}"]`);
        if (targetEl && "outerHTML" in targetEl) {
          const newSvg = renderSingleShapeSvg(doc, shape, renderOpts);
          try {
            (targetEl as SVGElement).outerHTML = newSvg;
          } catch {
            domPatched = false;
            break;
          }
        } else {
          domPatched = false;
          break;
        }
      }

      if (domPatched) {
        renderedDoc = doc;
        renderedVisibleIds = visibleShapeIds;
        return;
      }
    }

    renderedDoc = doc;
    renderedVisibleIds = visibleShapeIds;

    docScene.innerHTML = documentToSvg(doc, renderOpts);
  }

  function renderOverlays(): void {
    if (isDestroyed) return;
    const cam = canvas.getCamera();
    const overlayCtx: EditorOverlayContext = {
      doc,
      selectedIds: canvas.getSelectedIds(),
      camera: cam,
      zoom: cam.zoom,
      canvas,
    };
    const hostOverlays = options.renderCustomOverlays?.(overlayCtx) ?? [];
    const pluginOverlays = pluginOverlayRenderers.flatMap((fn) => fn(overlayCtx));
    const customOverlays =
      hostOverlays.length > 0 || pluginOverlays.length > 0
        ? [...hostOverlays, ...pluginOverlays]
        : undefined;
    const overlays = computeEditorOverlays({
      doc,
      selectedId: canvas.getSelectedId(),
      selectedIds: canvas.getSelectedIds(),
      gesture,
      tool: activeTool,
      lastWorld,
      zoom: cam.zoom,
      customOverlays,
    });
    overlayScene.innerHTML = overlays.join("");
  }

  function renderGrid(): void {
    if (isDestroyed) return;
    const snapCfg = typeof options.snapping === "object" ? options.snapping : undefined;
    const gridCfg = snapCfg?.grid;
    const showGrid = gridCfg === true || (typeof gridCfg === "object" && gridCfg.showGrid === true);
    if (!showGrid) {
      if (gridScene.innerHTML !== "") {
        gridScene.innerHTML = "";
      }
      return;
    }
    const gridSize = typeof gridCfg === "object" ? (gridCfg.size ?? 16) : 16;
    const subdivisions = typeof gridCfg === "object" ? (gridCfg.subdivisions ?? 1) : 1;
    const cam = canvas.getCamera();
    const rect = svg.getBoundingClientRect();
    const width = rect.width > 0 ? rect.width : container.clientWidth || 1000;
    const height = rect.height > 0 ? rect.height : container.clientHeight || 800;
    const viewportBox = cameraToViewportBox(cam, width, height, gridSize * 2);
    const instanceId = options.instanceId ?? canvas.getInstanceId() ?? "default";
    gridScene.innerHTML = renderGridToSvg(
      viewportBox,
      cam.zoom,
      gridSize,
      instanceId,
      subdivisions,
    );
  }

  function render(): void {
    if (isDestroyed) return;
    updateCameraTransform();
    renderGrid();
    renderDocument();
    renderOverlays();
  }

  function execute(commands: Command | readonly Command[], opts?: { record?: boolean }): void {
    if (isDestroyed) return;
    const cmds = Array.isArray(commands) ? commands : [commands];
    if (cmds.length === 0) return;
    try {
      const result = applyTransaction(doc, createTransaction(cmds));
      if (result.document === doc && result.inverse.length === 0) {
        return;
      }
      const hasStructuralChange = cmds.some(isStructuralMutationCommand);
      if (hasStructuralChange) {
        canvas.invalidateSpatialIndex();
      }
      const isAllPropertyMutations = cmds.every(isPropertyMutationCommand);
      const affectedShapeIds = isAllPropertyMutations
        ? new Set((cmds as Array<{ id: ShapeId }>).map((c) => c.id))
        : undefined;

      canvas.batch(() => {
        doc = result.document;
        reconcileSelection();
        if (opts?.record !== false && result.inverse.length > 0) {
          history = recordHistory(history, result.inverse);
          canvas.emit(CONTROLLER_EVENTS.historyChanged);
        }
        canvas.emit(CONTROLLER_EVENTS.documentChanged);
      });
      renderDocument(false, affectedShapeIds);
      renderOverlays();
    } catch (err) {
      if (options.onError) {
        options.onError(err);
      } else {
        handleError(err);
        throw err;
      }
    }
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1;
    const deltaX = event.deltaX * factor;
    const deltaY = event.deltaY * factor;
    const r = svg.getBoundingClientRect();
    const screen = { x: event.clientX - r.left, y: event.clientY - r.top };
    if (event.ctrlKey || event.metaKey) {
      canvas.zoomAt(screen, Math.exp(-deltaY * 0.002));
    } else {
      canvas.panBy({ x: -deltaX, y: -deltaY });
    }
  }

  const wheelOpts: AddEventListenerOptions = abortSignal
    ? { passive: false, signal: abortSignal }
    : { passive: false };
  svg.addEventListener("wheel", onWheel, wheelOpts);

  function updateCursor(): void {
    const customTool = customToolRegistry[activeTool];
    if (!spacePressed && customTool?.cursor) {
      svg.style.cursor = customTool.cursor;
      return;
    }
    svg.style.cursor = resolveToolCursor(activeTool, spacePressed);
  }

  function openInlineTextEditorForShape(shapeId: ShapeId): void {
    const hitShape = doc.shapes[shapeId];
    if (hitShape === undefined || hitShape.kind !== SHAPE_KINDS.text) return;
    activeTextEditor?.close(true);
    activeTextEditor = mountInlineTextEditor({
      container,
      shapeId,
      box: absoluteBoundingBox(doc, hitShape),
      camera: canvas.getCamera(),
      initialText: hitShape.content ?? "",
      onCommit: (id, text) => {
        activeTextEditor = null;
        execute([{ type: COMMANDS.setShapeContent, id, content: text }]);
      },
      onCancel: () => {
        activeTextEditor = null;
      },
    });
  }

  const detachPointer = attachPointerListeners(
    {
      svg,
      canvas,
      getDoc: () => doc,
      getTool: () => activeTool,
      setTool: (t) => {
        activeTool = t;
        canvas.emit(CONTROLLER_EVENTS.toolChanged);
        updateCursor();
        renderOverlays();
      },
      getSpacePressed: () => spacePressed,
      execute: (cmds) => execute(cmds),
      render: () => renderOverlays(),
      renderDocument: (force) => renderDocument(force),
      getGesture: () => gesture,
      setGesture: (g) => {
        gesture = g;
      },
      setLastWorld: (p) => {
        lastWorld = p;
      },
      nestingMode: options.nestingMode ?? "containers-only",
      nextShapeId: idSequence.nextShapeId,
      interceptPointerDown: options.interceptPointerDown,
      onDoubleClick: (hitId) => {
        openInlineTextEditorForShape(hitId);
        options.onDoubleClick?.(hitId);
      },
      snapConfig: options.snapping,
      aspectConstraintKey: options.aspectConstraintKey,
      getCustomTool: (toolId) => customToolRegistry[toolId],
      getEditor: () => editorApi,
      onError: handleError,
    },
    abortSignal,
  );

  const detachKeyboard = attachKeyboardListeners(
    {
      canvas,
      container,
      svg,
      getDoc: () => doc,
      setDoc: (nextDoc) => {
        doc = nextDoc;
        reconcileSelection();
        renderDocument();
        renderOverlays();
      },
      getHistory: () => history,
      setHistory: (nextHistory) => {
        history = nextHistory;
      },
      setTool: (t) => {
        activeTool = t;
        canvas.emit(CONTROLLER_EVENTS.toolChanged);
        updateCursor();
        renderOverlays();
      },
      setSpacePressed: (pressed) => {
        spacePressed = pressed;
        updateCursor();
      },
      resetGesture: () => {
        gesture = null;
      },
      execute: (cmds) => execute(cmds),
      render: () => renderOverlays(),
      nextShapeId: idSequence.nextShapeId,
      getPluginShortcuts: () => pluginShortcuts,
      getEditor: () => editorApi,
      openInlineTextEditor: openInlineTextEditorForShape,
      onError: handleError,
    },
    abortSignal,
  );

  const unsubCamera = canvas.subscribe(CONTROLLER_EVENTS.cameraChanged, () => {
    updateCameraTransform();
    renderDocument();
    renderOverlays();
  });
  const unsubSelection = canvas.subscribe(CONTROLLER_EVENTS.selectionChanged, () => {
    renderDocument();
    renderOverlays();
  });

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      if (isDestroyed) return;
      renderDocument();
      renderOverlays();
    });
    resizeObserver.observe(container);
  }

  if (options.customShapes) {
    for (const ext of options.customShapes) {
      registerCustomShape(ext);
    }
  }

  render();
  updateCursor();

  function resetDoc(nextDoc: Document, preserveHistory?: boolean): void {
    canvas.invalidateSpatialIndex();
    const validated = validateAndHydrateDocument(nextDoc);
    doc = validated;
    idSequence.seed(validated);
    if (!preserveHistory) {
      history = EMPTY_HISTORY;
      canvas.emit(CONTROLLER_EVENTS.historyChanged);
    }
    canvas.clearSelection();
    canvas.emit(CONTROLLER_EVENTS.documentChanged);
    renderDocument();
    renderOverlays();
  }

  function applyHistory(result: UndoRedoResult | null): boolean {
    if (result === null) return false;
    canvas.invalidateSpatialIndex();
    doc = result.document;
    history = result.history;
    reconcileSelection();
    canvas.emit(CONTROLLER_EVENTS.historyChanged);
    canvas.emit(CONTROLLER_EVENTS.documentChanged);
    renderDocument();
    renderOverlays();
    if (result.error !== undefined) {
      handleError(result.error);
    }
    return true;
  }

  const editorApi: Editor = {
    container,
    svg,
    canvas,
    getDocument: () => doc,
    setDocument: (nextDoc, opts?: SetDocumentOptions) => resetDoc(nextDoc, opts?.preserveHistory),
    loadJson: (json, opts?: SetDocumentOptions) =>
      resetDoc(parseDocument(json), opts?.preserveHistory),
    toJson: () => {
      const hasCustomSerializers = Object.values(customShapeRegistry).some((ext) =>
        Boolean(ext?.serialize),
      );
      if (!hasCustomSerializers) {
        return serializeDocument(doc);
      }
      const shapes: Shape[] = [];
      let modified = false;
      for (const shape of Object.values(doc.shapes)) {
        if (isRootId(shape.id)) continue;
        const ext = customShapeRegistry[shape.kind];
        if (ext?.serialize && isCustomShape(shape)) {
          const serializedData = ext.serialize(shape);
          shapes.push({
            ...shape,
            customData: serializedData,
          });
          modified = true;
        } else {
          shapes.push(shape);
        }
      }
      const docToSerialize = modified ? createDocument(shapes) : doc;
      return serializeDocument(docToSerialize);
    },
    toSvg: () =>
      exportDocumentToSvg(doc, {
        customRenderers: activeCustomRenderers,
        instanceId: options.instanceId ?? canvas.getInstanceId(),
      }),
    setTextContent: (id: ShapeId, content: string | null) => {
      execute([{ type: COMMANDS.setShapeContent, id, content }]);
    },
    setShapeStyle: (id: ShapeId, style) => {
      execute([{ type: COMMANDS.setShapeStyle, id, ...style }]);
    },
    setShapePluginData: (id: ShapeId, pluginId: PluginId, data: unknown | null) => {
      execute([{ type: COMMANDS.setShapePluginData, id, pluginId, data }]);
    },
    bringToFront: (ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      if (targetIds.length > 0) {
        execute([
          {
            type: COMMANDS.reorderShapes,
            ids: targetIds,
            operation: REORDER_OPERATIONS.bringToFront,
          },
        ]);
      }
    },
    sendToBack: (ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      if (targetIds.length > 0) {
        execute([
          {
            type: COMMANDS.reorderShapes,
            ids: targetIds,
            operation: REORDER_OPERATIONS.sendToBack,
          },
        ]);
      }
    },
    bringForward: (ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      if (targetIds.length > 0) {
        execute([
          {
            type: COMMANDS.reorderShapes,
            ids: targetIds,
            operation: REORDER_OPERATIONS.bringForward,
          },
        ]);
      }
    },
    sendBackward: (ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      if (targetIds.length > 0) {
        execute([
          {
            type: COMMANDS.reorderShapes,
            ids: targetIds,
            operation: REORDER_OPERATIONS.sendBackward,
          },
        ]);
      }
    },
    alignShapes: (alignment: ShapeAlignment, ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      const cmds = buildAlignCommands(doc, targetIds, alignment);
      if (cmds.length > 0) {
        execute(cmds);
      }
    },
    distributeShapes: (axis: DistributeAxis, ids?: readonly ShapeId[]) => {
      const targetIds = ids ?? canvas.getSelectedIds();
      const cmds = buildDistributeCommands(doc, targetIds, axis);
      if (cmds.length > 0) {
        execute(cmds);
      }
    },
    execute,
    undo: () => applyHistory(undo(doc, history)),
    redo: () => applyHistory(redo(doc, history)),
    canUndo: () => history.undoStack.length > 0,
    canRedo: () => history.redoStack.length > 0,
    getTool: () => activeTool,
    setTool: (nextTool) => {
      activeTool = nextTool;
      canvas.emit(CONTROLLER_EVENTS.toolChanged);
      updateCursor();
      renderOverlays();
    },

    getSelection: () => canvas.getSelectedIds(),
    select: (id) => {
      canvas.select(id, doc);
    },
    selectMany: (ids) => {
      canvas.selectMany(ids, doc);
    },
    reconcileSelection: () => reconcileSelection(),
    clearSelection: () => canvas.clearSelection(),
    getCamera: () => canvas.getCamera(),
    setCamera: (cam) => canvas.setCamera(cam),
    zoomIn: () => {
      const r = svg.getBoundingClientRect();
      canvas.zoomAt({ x: r.width / 2, y: r.height / 2 }, 1.25);
    },
    zoomOut: () => {
      const r = svg.getBoundingClientRect();
      canvas.zoomAt({ x: r.width / 2, y: r.height / 2 }, 0.8);
    },
    resetZoom: () => canvas.setCamera(DEFAULT_CAMERA),
    subscribe: (event, listener) => canvas.subscribe(event, listener),
    registerCustomShape,
    use: (plugin: CanvasPlugin): (() => void) => {
      if (plugin.shapes) {
        for (const ext of plugin.shapes) {
          registerCustomShape(ext);
        }
      }
      if (plugin.tools) {
        for (const t of plugin.tools) {
          customToolRegistry[t.id] = t;
        }
      }
      if (plugin.shortcuts) {
        pluginShortcuts.push(...plugin.shortcuts);
      }
      if (plugin.renderOverlays) {
        pluginOverlayRenderers.push(plugin.renderOverlays);
      }
      if (plugin.toolbarItems) {
        pluginToolbarItems.push(...plugin.toolbarItems);
      }
      const userTeardown = plugin.setup?.(editorApi);
      const teardown = (): void => {
        if (plugin.tools) {
          for (const t of plugin.tools) {
            delete customToolRegistry[t.id];
          }
        }
        if (plugin.shortcuts) {
          for (const s of plugin.shortcuts) {
            const idx = pluginShortcuts.indexOf(s);
            if (idx >= 0) pluginShortcuts.splice(idx, 1);
          }
        }
        if (plugin.renderOverlays) {
          const idx = pluginOverlayRenderers.indexOf(plugin.renderOverlays);
          if (idx >= 0) pluginOverlayRenderers.splice(idx, 1);
        }
        if (plugin.toolbarItems) {
          for (const item of plugin.toolbarItems) {
            const idx = pluginToolbarItems.indexOf(item);
            if (idx >= 0) pluginToolbarItems.splice(idx, 1);
          }
        }
        if (typeof userTeardown === "function") {
          userTeardown();
        }
        renderOverlays();
      };
      pluginTeardowns.push(teardown);
      toolbarDom?.sync();
      renderOverlays();
      return teardown;
    },
    getToolbarItems: () => resolveToolbarItems(editorApi, pluginToolbarItems, options.toolbar),
    getCustomShape: (kind: CustomShapeKind | string) => customShapeRegistry[kind],
    getCustomShapes: () => Object.values(customShapeRegistry),
    insertCustomShape: (
      kind: CustomShapeKind,
      box: BoundingBox,
      opts?: CustomShapeCreateOptions,
    ): Shape => {
      const ext = customShapeRegistry[kind];
      if (!ext) {
        throw new CanvasError(
          "unknownShapeKind",
          `cannot insert unregistered custom shape kind: ${kind}`,
        );
      }
      const shapeId = idSequence.nextShapeId(doc);
      const shape = createDefaultCustomShape(ext, shapeId, box, opts);
      if (ext.validate) {
        ext.validate(shape);
      }
      execute([{ type: COMMANDS.createShape, shape }]);
      canvas.select(shapeId);
      return shape;
    },
    render,
    destroy: () => {
      if (isDestroyed) return;
      isDestroyed = true;
      toolbarDom?.destroy();
      toolbarDom = null;
      unsubToolbarTool();
      unsubToolbarHistory();
      unsubToolbarSelection();
      for (const teardown of [...pluginTeardowns]) {
        teardown();
      }
      pluginTeardowns.length = 0;
      activeTextEditor?.close(false);
      activeTextEditor = null;
      if (abortController !== null) {
        abortController.abort();
      }
      detachPointer();
      detachKeyboard();
      unsubCamera();
      unsubSelection();
      canvas.clearListeners();
      svg.removeEventListener("wheel", onWheel);
      if (resizeObserver !== null) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (container.contains(svg)) container.removeChild(svg);
    },
  };

  if (options.plugins) {
    for (const plugin of options.plugins) {
      editorApi.use(plugin);
    }
  }

  const isToolbarEnabled =
    options.toolbar === true ||
    (typeof options.toolbar === "object" && options.toolbar.enabled !== false);
  toolbarDom = isToolbarEnabled
    ? mountToolbarDom(container, () => editorApi.getToolbarItems(), options.toolbar)
    : null;

  const unsubToolbarTool = canvas.subscribe(CONTROLLER_EVENTS.toolChanged, () => {
    toolbarDom?.sync();
  });
  const unsubToolbarHistory = canvas.subscribe(CONTROLLER_EVENTS.historyChanged, () => {
    toolbarDom?.sync();
  });
  const unsubToolbarSelection = canvas.subscribe(CONTROLLER_EVENTS.selectionChanged, () => {
    toolbarDom?.sync();
  });

  return editorApi;
}
