// Closed registry of canvas gesture kinds.
export const GESTURE_KINDS = {
  move: "move",
  draw: "draw",
  resize: "resize",
  rotate: "rotate",
  pan: "pan",
  press: "press",
  select: "select",
} as const;

export type GestureKind = (typeof GESTURE_KINDS)[keyof typeof GESTURE_KINDS];
