// Boundary parser: `unknown` in, typed `Document` out.
// Hand-rolled on purpose — zero runtime dependencies in the document core.
import type { BoundingBox, CustomShapeKind, Point, ShapeId, ShapeKind } from "@open-draw/contracts";
import {
  MAX_COORDINATE_BOUND,
  MAX_DOCUMENT_SHAPE_COUNT,
  MAX_PEN_PATH_POINTS,
  ROOT_ID,
  SHAPE_KINDS,
  SHAPE_KIND_VALUES,
  isValidCustomShapeKind,
  parseShapeId,
} from "@open-draw/contracts";
import type { Document } from "./document";
import { SCHEMA_VERSION, createDocument } from "./document";
import { DocumentError } from "./errors";
import { BASE_SHAPE_KEY_SET, type CustomShape, type Shape } from "./shape";
import { parseMeta } from "./meta-validation";
import { validateDocumentDepth } from "./depth-validation";

export { validateDocumentDepth } from "./depth-validation";
export { parseMeta } from "./meta-validation";
export { parseShape };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parsePoint(value: unknown, context: string): Point {
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) {
    throw new DocumentError("invalidShape", `${context} must be { x, y } with finite numbers`);
  }
  return { x: value.x, y: value.y };
}

function parseBoundingBox(value: unknown): BoundingBox {
  if (
    !isRecord(value) ||
    !isFiniteNumber(value.x) ||
    !isFiniteNumber(value.y) ||
    !isFiniteNumber(value.width) ||
    !isFiniteNumber(value.height) ||
    value.width <= 0 ||
    value.height <= 0 ||
    Math.abs(value.x) > MAX_COORDINATE_BOUND ||
    Math.abs(value.y) > MAX_COORDINATE_BOUND ||
    value.width > MAX_COORDINATE_BOUND ||
    value.height > MAX_COORDINATE_BOUND
  ) {
    throw new DocumentError(
      "invalidShape",
      `boundingBox must be { x, y, width, height } with finite numbers, positive dimensions, and within ±${MAX_COORDINATE_BOUND}`,
    );
  }
  return { x: value.x, y: value.y, width: value.width, height: value.height };
}

function parseKind(value: unknown): ShapeKind {
  if (typeof value !== "string") {
    throw new DocumentError("invalidShape", "shape kind must be a string");
  }
  if (SHAPE_KIND_VALUES.has(value)) {
    return value as ShapeKind;
  }
  if (isValidCustomShapeKind(value)) {
    return value as CustomShapeKind;
  }
  throw new DocumentError("invalidShape", `unrecognized shape kind: ${value}`);
}

function parseParentId(value: unknown): ShapeId | typeof ROOT_ID {
  if (typeof value !== "string") {
    throw new DocumentError("invalidShape", "parent must be a string");
  }
  if (value === ROOT_ID) {
    return ROOT_ID;
  }
  try {
    return parseShapeId(value);
  } catch (err) {
    throw new DocumentError(
      "invalidShape",
      `parent is not a valid shape id: ${(err as Error).message}`,
    );
  }
}

export { parseColor, parseStrokeWidth, parseFillStyle } from "./style-validation";
import { parseColor, parseStrokeWidth, parseFillStyle } from "./style-validation";
import type { FillStyle } from "@open-draw/contracts";

function parseShape(value: unknown): Shape {
  if (!isRecord(value)) {
    throw new DocumentError("invalidShape", "shape must be an object");
  }
  if (typeof value.id !== "string") {
    throw new DocumentError("invalidShape", "shape id must be a string");
  }
  let id: ShapeId;
  try {
    id = parseShapeId(value.id);
  } catch (err) {
    throw new DocumentError("invalidShape", `shape id is invalid: ${(err as Error).message}`);
  }
  const kind = parseKind(value.kind);
  const rawParent = value.parentId !== undefined ? value.parentId : value.parent;
  const parentId = parseParentId(rawParent);
  const boundingBox = parseBoundingBox(value.boundingBox);
  if (value.label !== undefined && typeof value.label !== "string") {
    throw new DocumentError("invalidShape", "label must be a string when present");
  }
  if (value.content !== undefined && typeof value.content !== "string") {
    throw new DocumentError("invalidShape", "content must be a string when present");
  }
  let fill: string | undefined;
  if (value.fill !== undefined) {
    fill = parseColor(value.fill, "fill");
  }
  let stroke: string | undefined;
  if (value.stroke !== undefined) {
    stroke = parseColor(value.stroke, "stroke");
  }
  let strokeWidth: number | undefined;
  if (value.strokeWidth !== undefined) {
    strokeWidth = parseStrokeWidth(value.strokeWidth);
  }
  let fillStyle: FillStyle | undefined;
  if (value.fillStyle !== undefined) {
    fillStyle = parseFillStyle(value.fillStyle);
  }
  if (value.rotation !== undefined && !isFiniteNumber(value.rotation)) {
    throw new DocumentError("invalidShape", "rotation must be a finite number when present");
  }
  const meta = parseMeta(value.meta);
  const base = {
    id,
    kind,
    parentId,
    boundingBox,
    ...(value.label === undefined ? {} : { label: value.label }),
    ...(value.content === undefined ? {} : { content: value.content }),
    ...(fill === undefined ? {} : { fill }),
    ...(stroke === undefined ? {} : { stroke }),
    ...(strokeWidth === undefined ? {} : { strokeWidth }),
    ...(fillStyle === undefined ? {} : { fillStyle }),
    ...(value.rotation === undefined ? {} : { rotation: value.rotation }),
    meta,
  };

  // Validated cast at the boundary: kind membership was checked above and the
  // kind-specific fields are checked right here.
  if (kind === SHAPE_KINDS.line) {
    const start = parsePoint(value.start, "line start");
    const end = parsePoint(value.end, "line end");
    const validArrows = new Set(["none", "triangle", "open"]);
    if (
      value.startArrow !== undefined &&
      (typeof value.startArrow !== "string" || !validArrows.has(value.startArrow))
    ) {
      throw new DocumentError("invalidShape", `invalid startArrow: ${String(value.startArrow)}`);
    }
    if (
      value.endArrow !== undefined &&
      (typeof value.endArrow !== "string" || !validArrows.has(value.endArrow))
    ) {
      throw new DocumentError("invalidShape", `invalid endArrow: ${String(value.endArrow)}`);
    }
    return {
      ...base,
      kind,
      start,
      end,
      ...(value.startArrow === undefined ? {} : { startArrow: value.startArrow }),
      ...(value.endArrow === undefined ? {} : { endArrow: value.endArrow }),
    } as Shape;
  }
  if (kind === SHAPE_KINDS.penPath) {
    if (!Array.isArray(value.points)) {
      throw new DocumentError("invalidShape", "pen-path points must be an array");
    }
    if (value.points.length > MAX_PEN_PATH_POINTS) {
      throw new DocumentError(
        "invalidShape",
        `pen-path points count (${value.points.length}) exceeds maximum allowed points (${MAX_PEN_PATH_POINTS})`,
      );
    }
    const points = value.points.map((pt, i) => parsePoint(pt, `pen-path point[${i}]`));
    return { ...base, kind, points } as Shape;
  }
  if (typeof kind === "string" && !SHAPE_KIND_VALUES.has(kind)) {
    // Custom shape: preserve any extra non-base properties
    const extra: Record<string, unknown> = {};
    if (typeof value.customData === "object" && value.customData !== null) {
      for (const [k, v] of Object.entries(value.customData)) {
        if (k === "__proto__" || k === "constructor" || k === "prototype") {
          throw new DocumentError("invalidDocument", `forbidden customData key: ${k}`);
        }
        extra[k] = v;
      }
    }
    for (const [k, v] of Object.entries(value)) {
      if (!BASE_SHAPE_KEY_SET.has(k) && k !== "customData") {
        if (k === "__proto__" || k === "constructor" || k === "prototype") {
          throw new DocumentError("invalidDocument", `forbidden property key: ${k}`);
        }
        extra[k] = v;
      }
    }
    const custom: CustomShape = {
      ...base,
      kind: kind as CustomShapeKind,
      ...(Object.keys(extra).length > 0 ? { customData: extra } : {}),
    };
    return custom;
  }
  return base as Shape;
}

export function parseDocument(input: unknown): Document {
  if (!isRecord(input)) {
    throw new DocumentError("invalidDocument", "a document must be an object");
  }
  if (!isRecord(input.schema) || input.schema.version !== SCHEMA_VERSION) {
    throw new DocumentError("invalidSchema", `expected schema version ${SCHEMA_VERSION}`);
  }
  if (!isRecord(input.shapes)) {
    throw new DocumentError("invalidDocument", "shapes must be a record keyed by shape id");
  }

  // Pre-validate document depth before expensive per-shape parsing
  validateDocumentDepth(input.shapes);

  const shapeEntries = Object.entries(input.shapes);
  if (shapeEntries.length > MAX_DOCUMENT_SHAPE_COUNT) {
    throw new DocumentError(
      "documentShapeCountExceeded",
      `shape count (${shapeEntries.length}) exceeds maximum allowed shapes (${MAX_DOCUMENT_SHAPE_COUNT})`,
    );
  }

  const shapes: Shape[] = [];
  for (const [key, entry] of shapeEntries) {
    const shape = parseShape(entry);
    if (shape.id !== key) {
      throw new DocumentError("invalidShape", `record key must match shape id: ${key}`);
    }
    shapes.push(shape);
  }
  return createDocument(shapes);
}
