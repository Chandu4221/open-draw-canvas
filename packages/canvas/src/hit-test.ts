// Pure hit-testing over the canonical document: no cached truth.
// Topmost = last in the pre-order walk. Handles are picked in screen space.
import { isRootId, type BoundingBox, type Point, type ShapeId } from "@open-draw/contracts";
import {
  absoluteBoundingBox,
  ancestorsOf,
  shapeListInOrder,
  type Document,
} from "@open-draw/document";
import { worldToScreen, type Camera } from "./camera";
import { rotatePointAround } from "./geometry";
import { HANDLES, type HandleId } from "./handles";
import type { ShapeKindRegistry } from "./register-shape-kind";
import {
  querySpatialIndexBox,
  querySpatialIndexPoint,
  type SpatialIndex,
} from "./spatial/spatial-index";

export const HANDLE_PICK_RADIUS_PX = 8;
export const ROTATE_HANDLE_OFFSET_PX = 24;

export function pointInBox(box: BoundingBox, point: Point): boolean {
  return (
    point.x >= box.x &&
    point.x < box.x + box.width &&
    point.y >= box.y &&
    point.y < box.y + box.height
  );
}

export function boxIntersectsBox(a: BoundingBox, b: BoundingBox): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function pickShapesInBox(
  document: Document,
  marqueeBox: BoundingBox,
  spatialIndex?: SpatialIndex,
): readonly ShapeId[] {
  const result: ShapeId[] = [];
  if (spatialIndex !== undefined) {
    const candidates = querySpatialIndexBox(spatialIndex, marqueeBox);
    for (const item of candidates) {
      const box = item.box;
      const enclosesMarquee =
        box.x <= marqueeBox.x &&
        box.y <= marqueeBox.y &&
        box.x + box.width >= marqueeBox.x + marqueeBox.width &&
        box.y + box.height >= marqueeBox.y + marqueeBox.height;

      if (!enclosesMarquee && boxIntersectsBox(box, marqueeBox)) {
        result.push(item.id);
      }
    }
    return result;
  }

  for (const shape of Object.values(document.shapes)) {
    const box = absoluteBoundingBox(document, shape);
    const enclosesMarquee =
      box.x <= marqueeBox.x &&
      box.y <= marqueeBox.y &&
      box.x + box.width >= marqueeBox.x + marqueeBox.width &&
      box.y + box.height >= marqueeBox.y + marqueeBox.height;

    if (!enclosesMarquee && boxIntersectsBox(box, marqueeBox)) {
      result.push(shape.id);
    }
  }
  return result;
}

export function pickShape(
  document: Document,
  worldPoint: Point,
  registry?: ShapeKindRegistry,
  spatialIndex?: SpatialIndex,
): ShapeId | null {
  if (spatialIndex !== undefined) {
    const candidates = querySpatialIndexPoint(spatialIndex, worldPoint, 8);
    for (const item of candidates) {
      const shape = document.shapes[item.id];
      if (shape === undefined) continue;
      const rotation = shape.rotation ?? 0;
      const hitBox = rotation !== 0 ? absoluteBoundingBox(document, shape) : item.box;
      const testPoint =
        rotation !== 0
          ? rotatePointAround(
              worldPoint,
              { x: hitBox.x + hitBox.width / 2, y: hitBox.y + hitBox.height / 2 },
              -rotation,
            )
          : worldPoint;
      const customTester = registry?.get(shape.kind)?.hitTest;
      if (customTester !== undefined) {
        if (customTester(hitBox, shape, testPoint)) {
          return shape.id;
        }
      } else if (pointInBox(hitBox, testPoint)) {
        return shape.id;
      }
    }
    return null;
  }

  const ordered = shapeListInOrder(document);
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const shape = ordered[index]!;
    const box = absoluteBoundingBox(document, shape);
    const rotation = shape.rotation ?? 0;
    const testPoint =
      rotation !== 0
        ? rotatePointAround(
            worldPoint,
            { x: box.x + box.width / 2, y: box.y + box.height / 2 },
            -rotation,
          )
        : worldPoint;
    const customTester = registry?.get(shape.kind)?.hitTest;
    if (customTester !== undefined) {
      if (customTester(box, shape, testPoint)) {
        return shape.id;
      }
    } else if (pointInBox(box, testPoint)) {
      return shape.id;
    }
  }
  return null;
}

export function pickRotateHandle(
  camera: Camera,
  worldBox: BoundingBox,
  screenPoint: Point,
  rotation = 0,
): boolean {
  const zoom = camera.zoom > 0 ? camera.zoom : 1;
  const cx = worldBox.x + worldBox.width / 2;
  const cy = worldBox.y + worldBox.height / 2;
  const unrotatedHandle: Point = {
    x: cx,
    y: worldBox.y - ROTATE_HANDLE_OFFSET_PX / zoom,
  };
  const worldHandle =
    rotation !== 0
      ? rotatePointAround(unrotatedHandle, { x: cx, y: cy }, rotation)
      : unrotatedHandle;
  const hs = worldToScreen(camera, worldHandle);
  return Math.hypot(screenPoint.x - hs.x, screenPoint.y - hs.y) <= HANDLE_PICK_RADIUS_PX;
}

export function pickHandle(
  camera: Camera,
  worldBox: BoundingBox,
  screenPoint: Point,
): HandleId | null {
  const midX = worldBox.x + worldBox.width / 2;
  const midY = worldBox.y + worldBox.height / 2;
  const right = worldBox.x + worldBox.width;
  const bottom = worldBox.y + worldBox.height;

  const handles: ReadonlyArray<readonly [HandleId, Point]> = [
    [HANDLES.nw, { x: worldBox.x, y: worldBox.y }],
    [HANDLES.ne, { x: right, y: worldBox.y }],
    [HANDLES.se, { x: right, y: bottom }],
    [HANDLES.sw, { x: worldBox.x, y: bottom }],
    [HANDLES.n, { x: midX, y: worldBox.y }],
    [HANDLES.s, { x: midX, y: bottom }],
    [HANDLES.w, { x: worldBox.x, y: midY }],
    [HANDLES.e, { x: right, y: midY }],
  ];
  for (const [handle, position] of handles) {
    const onScreen = worldToScreen(camera, position);
    if (
      Math.abs(onScreen.x - screenPoint.x) <= HANDLE_PICK_RADIUS_PX &&
      Math.abs(onScreen.y - screenPoint.y) <= HANDLE_PICK_RADIUS_PX
    ) {
      return handle;
    }
  }
  return null;
}

// Double-click selection drill-down:
// Single click selects root container; double click drills into children.
export function resolveSelectionDrillDown(
  document: Document,
  hitShapeId: ShapeId,
  currentSelectedId: ShapeId | null,
  isDoubleClick = false,
): ShapeId {
  const shape = document.shapes[hitShapeId];
  if (shape === undefined) {
    return hitShapeId;
  }
  const ancestors = ancestorsOf(document, shape);
  const path: ShapeId[] = [];
  for (let i = ancestors.length - 1; i >= 0; i -= 1) {
    path.push(ancestors[i]!.id);
  }
  path.push(hitShapeId);

  if (path.length === 1) {
    return path[0]!;
  }

  const selectedShape = currentSelectedId !== null ? document.shapes[currentSelectedId] : undefined;
  if (selectedShape === undefined) {
    return isDoubleClick ? path[1]! : path[0]!;
  }

  // Sibling direct selection: if already drilled to the same parent, select sibling directly on single click
  if (!isDoubleClick && selectedShape.parentId === shape.parentId && !isRootId(shape.parentId)) {
    return hitShapeId;
  }

  const selectedAncestors = ancestorsOf(document, selectedShape);
  const selectedPath: ShapeId[] = [];
  for (let i = selectedAncestors.length - 1; i >= 0; i -= 1) {
    selectedPath.push(selectedAncestors[i]!.id);
  }
  selectedPath.push(selectedShape.id);

  let commonDepth = 0;
  while (
    commonDepth < selectedPath.length &&
    commonDepth < path.length &&
    selectedPath[commonDepth] === path[commonDepth]
  ) {
    commonDepth += 1;
  }

  if (commonDepth === 0) {
    return isDoubleClick ? path[1]! : path[0]!;
  }

  if (isDoubleClick) {
    const targetDepth = Math.min(path.length - 1, commonDepth);
    return path[targetDepth]!;
  }

  const targetDepth = Math.max(0, commonDepth - 1);
  return path[targetDepth]!;
}
