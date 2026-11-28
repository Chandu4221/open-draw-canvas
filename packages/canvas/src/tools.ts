// Closed registry of interaction tools.
// Tools are transient view state — never stored in the document.
// Serialized values are kebab-case, so the type derives from the values.
export const TOOLS = {
  select: "select",
  drawRect: "draw-rect",
  drawEllipse: "draw-ellipse",
  drawLine: "draw-line",
  drawPenPath: "draw-pen-path",
  drawText: "draw-text",
} as const;

export type ToolId = (typeof TOOLS)[keyof typeof TOOLS];
