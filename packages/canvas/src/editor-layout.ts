// Pure layout command builders for aligning and distributing shapes.
import type { ShapeId } from "@open-draw/contracts";
import {
  absoluteBoundingBox,
  COMMANDS,
  pruneSelectedDescendants,
  type Command,
  type Document,
} from "@open-draw/document";
import { unionBoxes } from "./geometry";

export type ShapeAlignment = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";

export function buildAlignCommands(
  doc: Document,
  ids: readonly ShapeId[],
  alignment: ShapeAlignment,
): readonly Command[] {
  const topIds = pruneSelectedDescendants(doc, ids);
  const items = topIds
    .map((id) => {
      const shape = doc.shapes[id];
      return shape ? { id, box: absoluteBoundingBox(doc, shape) } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (items.length < 2) return [];

  const bounds = unionBoxes(items.map((i) => i.box));
  if (!bounds) return [];

  const commands: Command[] = [];
  for (const { id, box } of items) {
    let dx = 0;
    let dy = 0;
    switch (alignment) {
      case "left":
        dx = bounds.x - box.x;
        break;
      case "center":
        dx = bounds.x + bounds.width / 2 - (box.x + box.width / 2);
        break;
      case "right":
        dx = bounds.x + bounds.width - (box.x + box.width);
        break;
      case "top":
        dy = bounds.y - box.y;
        break;
      case "middle":
        dy = bounds.y + bounds.height / 2 - (box.y + box.height / 2);
        break;
      case "bottom":
        dy = bounds.y + bounds.height - (box.y + box.height);
        break;
    }
    if (dx !== 0 || dy !== 0) {
      commands.push({ type: COMMANDS.moveShapes, ids: [id], dx, dy });
    }
  }
  return commands;
}

export function buildDistributeCommands(
  doc: Document,
  ids: readonly ShapeId[],
  axis: DistributeAxis,
): readonly Command[] {
  const topIds = pruneSelectedDescendants(doc, ids);
  const items = topIds
    .map((id) => {
      const shape = doc.shapes[id];
      return shape ? { id, box: absoluteBoundingBox(doc, shape) } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (items.length < 3) return [];

  const isHorizontal = axis === "horizontal";
  const sorted = [...items].sort((a, b) =>
    isHorizontal ? a.box.x - b.box.x : a.box.y - b.box.y,
  );

  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const firstStart = isHorizontal ? first.box.x : first.box.y;
  const lastEnd = isHorizontal
    ? last.box.x + last.box.width
    : last.box.y + last.box.height;
  const totalSpan = lastEnd - firstStart;
  const totalSize = sorted.reduce(
    (sum, item) => sum + (isHorizontal ? item.box.width : item.box.height),
    0,
  );
  const gap = (totalSpan - totalSize) / (sorted.length - 1);

  const commands: Command[] = [];
  let cursor = firstStart + (isHorizontal ? first.box.width : first.box.height) + gap;

  for (let i = 1; i < sorted.length - 1; i += 1) {
    const item = sorted[i]!;
    const currentPos = isHorizontal ? item.box.x : item.box.y;
    const size = isHorizontal ? item.box.width : item.box.height;
    const delta = cursor - currentPos;
    if (delta !== 0) {
      commands.push({
        type: COMMANDS.moveShapes,
        ids: [item.id],
        dx: isHorizontal ? delta : 0,
        dy: isHorizontal ? 0 : delta,
      });
    }
    cursor += size + gap;
  }

  return commands;
}
