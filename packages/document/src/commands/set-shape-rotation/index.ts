// SetShapeRotation: sets or clears (null) a shape's rotation in degrees around its box center.
// Inverse restores previous rotation.
import type { ShapeId } from "@open-draw/contracts";
import type { Command, CommandResult } from "..";
import type { Document } from "../../document";
import { createDocument } from "../../document";
import { DocumentError } from "../../errors";
import type { Shape } from "../../shape";
import { COMMANDS } from "../registry";

export interface SetShapeRotation {
  readonly type: (typeof COMMANDS)["setShapeRotation"];
  readonly id: ShapeId;
  readonly rotation: number | null;
}

export function normalizeRotationDegrees(degrees: number): number {
  const mod = ((degrees % 360) + 360) % 360;
  return mod > 180 ? mod - 360 : mod === 360 ? 0 : mod;
}

function withoutRotation(shape: Shape): Shape {
  const copy: { rotation?: number } = { ...shape };
  delete copy.rotation;
  return copy as Shape;
}

export function applySetShapeRotation(
  document: Document,
  command: SetShapeRotation,
): CommandResult {
  const shape = document.shapes[command.id];
  if (shape === undefined) {
    throw new DocumentError("shapeNotFound", `no shape with id: ${command.id}`);
  }
  if (command.rotation !== null && !Number.isFinite(command.rotation)) {
    throw new DocumentError("invalidCommand", "rotation must be a finite number or null");
  }
  const previousRotation = shape.rotation === undefined ? null : shape.rotation;
  const nextShape =
    command.rotation === null
      ? withoutRotation(shape)
      : ({ ...shape, rotation: normalizeRotationDegrees(command.rotation) } as Shape);
  const shapes = Object.values(document.shapes).map((entry) =>
    entry.id === command.id ? nextShape : entry,
  );
  const next = createDocument(shapes);
  const inverse: readonly Command[] = [
    { type: COMMANDS.setShapeRotation, id: command.id, rotation: previousRotation },
  ];
  return { document: next, inverse };
}
