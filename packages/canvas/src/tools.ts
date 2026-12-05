// Closed registry of built-in interaction tools and open custom tool contract.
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

export type BuiltinToolId = (typeof TOOLS)[keyof typeof TOOLS];

export type CustomToolId = string & { readonly __brand: "CustomToolId" };

export type ToolId = BuiltinToolId | CustomToolId;

const CUSTOM_TOOL_ID_PATTERN = /^[a-z0-9-]+:[a-z0-9-]+$/;

export function isValidCustomToolId(value: string): boolean {
  return CUSTOM_TOOL_ID_PATTERN.test(value);
}

export function parseCustomToolId(value: unknown): CustomToolId {
  if (typeof value !== "string" || !CUSTOM_TOOL_ID_PATTERN.test(value)) {
    throw new Error(`parseCustomToolId: invalid custom tool id: ${JSON.stringify(value)}`);
  }
  return value as CustomToolId;
}
