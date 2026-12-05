// Style rendering contracts.
// Pure data types and registries, zero dependencies.

/**
 * Closed registry of shape fill styles.
 */
export const FILL_STYLES = {
  none: "none",
  subtle: "subtle",
  solid: "solid",
  hatch: "hatch",
} as const;

export type FillStyle = (typeof FILL_STYLES)[keyof typeof FILL_STYLES];

export const FILL_STYLE_VALUES: ReadonlySet<string> = new Set(Object.values(FILL_STYLES));

export const ARROW_STYLES = {
  none: "none",
  triangle: "triangle",
  open: "open",
} as const;

export type ArrowStyle = (typeof ARROW_STYLES)[keyof typeof ARROW_STYLES];

export const ARROW_STYLE_VALUES: ReadonlySet<string> = new Set(Object.values(ARROW_STYLES));

/**
 * Context provided to shape renderers.
 */
export interface StyleRenderContext {
  readonly seed?: number;
  readonly zoom?: number;
}

/**
 * Pure function rendering a shape.
 */
export type StyleShapeRenderer<TShape = unknown, TBox = unknown> = (
  shape: TShape,
  box: TBox,
  context?: StyleRenderContext,
) => string;

/**
 * Registry of shape renderers.
 */
export type StyleRendererMap<TShape = unknown, TBox = unknown> = Readonly<
  Record<string, StyleShapeRenderer<TShape, TBox>>
>;
