// Pure gesture geometry: the draw and resize math, free functions
// over plain data. All boxes are in world space; the shell converts to
// parent-local before committing commands.
import type { BoundingBox, Point } from "@open-draw/contracts";
import { HANDLES, type HandleId } from "./handles";

export const MIN_SHAPE_SIZE = 1;

// A draw gesture anchored at `start`, wherever the pointer is now.
export function normalizeBox(start: Point, end: Point): BoundingBox {
  const sx = Number.isFinite(start.x) ? start.x : Number.isFinite(end.x) ? end.x : 0;
  const ex = Number.isFinite(end.x) ? end.x : Number.isFinite(start.x) ? start.x : 0;
  const sy = Number.isFinite(start.y) ? start.y : Number.isFinite(end.y) ? end.y : 0;
  const ey = Number.isFinite(end.y) ? end.y : Number.isFinite(start.y) ? start.y : 0;
  return {
    x: Math.min(sx, ex),
    y: Math.min(sy, ey),
    width: Math.max(MIN_SHAPE_SIZE, Math.abs(ex - sx)),
    height: Math.max(MIN_SHAPE_SIZE, Math.abs(ey - sy)),
  };
}

export function unionBoxes(boxes: readonly BoundingBox[]): BoundingBox | null {
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function normalizeSpan(anchor: number, dragged: number): { min: number; size: number } {
  if (dragged >= anchor) {
    return {
      min: anchor,
      size: Math.max(MIN_SHAPE_SIZE, dragged - anchor),
    };
  }
  const size = Math.max(MIN_SHAPE_SIZE, anchor - dragged);
  return {
    min: anchor - size,
    size,
  };
}

// Resizes from a corner or edge handle.
// Bidirectional resize: dragging past the anchored edge flips the box
// while preserving the anchor point as the opposite edge.
export function resizeBox(original: BoundingBox, handle: HandleId, worldPoint: Point): BoundingBox {
  const right = original.x + original.width;
  const bottom = original.y + original.height;
  const safeX = Number.isFinite(worldPoint.x)
    ? worldPoint.x
    : handle === HANDLES.w || handle === HANDLES.nw || handle === HANDLES.sw
      ? original.x
      : right;
  const safeY = Number.isFinite(worldPoint.y)
    ? worldPoint.y
    : handle === HANDLES.n || handle === HANDLES.ne || handle === HANDLES.nw
      ? original.y
      : bottom;
  switch (handle) {
    case HANDLES.se: {
      const spanX = normalizeSpan(original.x, safeX);
      const spanY = normalizeSpan(original.y, safeY);
      return { x: spanX.min, y: spanY.min, width: spanX.size, height: spanY.size };
    }
    case HANDLES.ne: {
      const spanX = normalizeSpan(original.x, safeX);
      const spanY = normalizeSpan(bottom, safeY);
      return { x: spanX.min, y: spanY.min, width: spanX.size, height: spanY.size };
    }
    case HANDLES.sw: {
      const spanX = normalizeSpan(right, safeX);
      const spanY = normalizeSpan(original.y, safeY);
      return { x: spanX.min, y: spanY.min, width: spanX.size, height: spanY.size };
    }
    case HANDLES.nw: {
      const spanX = normalizeSpan(right, safeX);
      const spanY = normalizeSpan(bottom, safeY);
      return { x: spanX.min, y: spanY.min, width: spanX.size, height: spanY.size };
    }
    case HANDLES.n: {
      const spanY = normalizeSpan(bottom, safeY);
      return { x: original.x, y: spanY.min, width: original.width, height: spanY.size };
    }
    case HANDLES.s: {
      const spanY = normalizeSpan(original.y, safeY);
      return { x: original.x, y: spanY.min, width: original.width, height: spanY.size };
    }
    case HANDLES.w: {
      const spanX = normalizeSpan(right, safeX);
      return { x: spanX.min, y: original.y, width: spanX.size, height: original.height };
    }
    case HANDLES.e: {
      const spanX = normalizeSpan(original.x, safeX);
      return { x: spanX.min, y: original.y, width: spanX.size, height: original.height };
    }
  }
}

export function flipHandle(handle: HandleId, flippedX: boolean, flippedY: boolean): HandleId {
  let result = handle;
  if (flippedX) {
    switch (result) {
      case HANDLES.nw:
        result = HANDLES.ne;
        break;
      case HANDLES.ne:
        result = HANDLES.nw;
        break;
      case HANDLES.se:
        result = HANDLES.sw;
        break;
      case HANDLES.sw:
        result = HANDLES.se;
        break;
      case HANDLES.w:
        result = HANDLES.e;
        break;
      case HANDLES.e:
        result = HANDLES.w;
        break;
      default:
        break;
    }
  }
  if (flippedY) {
    switch (result) {
      case HANDLES.nw:
        result = HANDLES.sw;
        break;
      case HANDLES.ne:
        result = HANDLES.se;
        break;
      case HANDLES.se:
        result = HANDLES.ne;
        break;
      case HANDLES.sw:
        result = HANDLES.nw;
        break;
      case HANDLES.n:
        result = HANDLES.s;
        break;
      case HANDLES.s:
        result = HANDLES.n;
        break;
      default:
        break;
    }
  }
  return result;
}

export function resizeBoxWithHandle(
  original: BoundingBox,
  handle: HandleId,
  worldPoint: Point,
): { boundingBox: BoundingBox; handle: HandleId } {
  const boundingBox = resizeBox(original, handle, worldPoint);
  const right = original.x + original.width;
  const bottom = original.y + original.height;

  const isWest = handle === HANDLES.nw || handle === HANDLES.w || handle === HANDLES.sw;
  const isEast = handle === HANDLES.ne || handle === HANDLES.e || handle === HANDLES.se;
  const isNorth = handle === HANDLES.nw || handle === HANDLES.n || handle === HANDLES.ne;
  const isSouth = handle === HANDLES.sw || handle === HANDLES.s || handle === HANDLES.se;

  const flippedX = (isWest && worldPoint.x > right) || (isEast && worldPoint.x < original.x);
  const flippedY = (isNorth && worldPoint.y > bottom) || (isSouth && worldPoint.y < original.y);

  return {
    boundingBox,
    handle: flipHandle(handle, flippedX, flippedY),
  };
}

export function constrainPointSquare(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx >= 0 ? side : -side),
    y: start.y + (dy >= 0 ? side : -side),
  };
}

export function constrainLineAngle45(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return end;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4;
  const snappedAngle = Math.round(angle / step) * step;
  return {
    x: start.x + Math.cos(snappedAngle) * dist,
    y: start.y + Math.sin(snappedAngle) * dist,
  };
}

export function constrainResizePoint(
  original: BoundingBox,
  handle: HandleId,
  worldPoint: Point,
): Point {
  const isCorner =
    handle === HANDLES.nw ||
    handle === HANDLES.ne ||
    handle === HANDLES.se ||
    handle === HANDLES.sw;
  if (!isCorner || original.width <= 0 || original.height <= 0) {
    return worldPoint;
  }
  const anchorX =
    handle === HANDLES.nw || handle === HANDLES.sw ? original.x + original.width : original.x;
  const anchorY =
    handle === HANDLES.nw || handle === HANDLES.ne ? original.y + original.height : original.y;

  const dx = worldPoint.x - anchorX;
  const dy = worldPoint.y - anchorY;
  const scale = Math.max(Math.abs(dx) / original.width, Math.abs(dy) / original.height);

  return {
    x: anchorX + (dx >= 0 ? 1 : -1) * original.width * scale,
    y: anchorY + (dy >= 0 ? 1 : -1) * original.height * scale,
  };
}

export function rotatePointAround(point: Point, center: Point, degrees: number): Point {
  if (!Number.isFinite(degrees) || degrees === 0) return point;
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

export function rotatedBoundingBox(box: BoundingBox, degrees: number): BoundingBox {
  if (!Number.isFinite(degrees) || degrees === 0) return box;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const center = { x: cx, y: cy };
  const corners = [
    rotatePointAround({ x: box.x, y: box.y }, center, degrees),
    rotatePointAround({ x: box.x + box.width, y: box.y }, center, degrees),
    rotatePointAround({ x: box.x + box.width, y: box.y + box.height }, center, degrees),
    rotatePointAround({ x: box.x, y: box.y + box.height }, center, degrees),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(MIN_SHAPE_SIZE, maxX - minX),
    height: Math.max(MIN_SHAPE_SIZE, maxY - minY),
  };
}
