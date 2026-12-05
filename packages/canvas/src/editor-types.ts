import type {
  BoundingBox,
  CustomShapeKind,
  FillStyle,
  PluginId,
  Point,
  ShapeId,
} from "@open-draw/contracts";
import type { Command, Document, Shape } from "@open-draw/document";
import type { ShapeSvgRenderer } from "@open-draw/renderer-svg";
import type { Camera } from "./camera";
import type { CanvasController, CanvasOptions } from "./create-canvas";
import type { ControllerEvent } from "./events";
import type { NestingMode } from "./editor-gestures";
import type { CustomToolId, ToolId } from "./tools";
import type { CustomShapeCreateOptions, CustomShapeExtension } from "./extension";

export interface EditorOverlayContext {
  readonly doc: Document;
  readonly selectedIds: readonly ShapeId[];
  readonly camera: Camera;
  readonly zoom: number;
  readonly canvas: CanvasController;
}

import type { SnapPriority } from "./snap-solver";
import type { DistributeAxis, ShapeAlignment } from "./editor-layout";

export type ToolbarPosition = "top" | "bottom" | "left" | "right";

export interface ToolbarConfig {
  readonly enabled?: boolean | undefined;
  readonly position?: ToolbarPosition | undefined;
  readonly include?: readonly string[] | undefined;
  readonly exclude?: readonly string[] | undefined;
  readonly className?: string | undefined;
}

export interface ResolvedToolbarItem {
  readonly id: string;
  readonly label: string;
  readonly kind: "tool" | "action";
  readonly toolId?: ToolId | undefined;
  readonly icon?: string | undefined;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly trigger: () => void;
}

export interface PluginToolPointerContext {
  readonly world: Point;
  readonly screen: Point;
  readonly canvas: CanvasController;
  readonly doc: Document;
  readonly editor: Editor;
}

export interface CustomToolDefinition {
  readonly id: CustomToolId;
  readonly label: string;
  readonly cursor?: string | undefined;
  readonly onPointerDown?:
    ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
  readonly onPointerMove?:
    ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
  readonly onPointerUp?:
    ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
}

export interface PluginShortcut {
  readonly code: string;
  readonly ctrlOrMeta?: boolean | undefined;
  readonly shift?: boolean | undefined;
  readonly alt?: boolean | undefined;
  readonly run: (editor: Editor) => void;
}

export interface ToolbarItemDescriptor {
  readonly id: string;
  readonly label: string;
  readonly kind: "tool" | "action";
  readonly toolId?: ToolId | undefined;
  readonly icon?: string | undefined;
  readonly isActive?: ((editor: Editor) => boolean) | undefined;
  readonly onClick?: ((editor: Editor) => void) | undefined;
}

export interface CanvasPlugin {
  readonly id: PluginId;
  readonly shapes?: readonly CustomShapeExtension[] | undefined;
  readonly tools?: readonly CustomToolDefinition[] | undefined;
  readonly shortcuts?: readonly PluginShortcut[] | undefined;
  readonly toolbarItems?: readonly ToolbarItemDescriptor[] | undefined;
  readonly renderOverlays?: ((context: EditorOverlayContext) => readonly string[]) | undefined;
  readonly setup?: ((editor: Editor) => void | (() => void)) | undefined;
}

export interface GridSnapConfig {
  readonly enabled?: boolean | undefined;
  readonly size?: number | undefined;
  readonly showGrid?: boolean | undefined;
  readonly subdivisions?: number | undefined;
}

export interface SnapConfig {
  readonly enabled?: boolean | undefined;
  readonly thresholdPx?: number | undefined;
  readonly shapes?: boolean | undefined;
  readonly grid?: boolean | GridSnapConfig | undefined;
  readonly priority?: SnapPriority | undefined;
}

export interface EditorOptions {
  readonly instanceId?: string | undefined;
  readonly document?: Document;
  readonly canvasOptions?: CanvasOptions;
  readonly tool?: ToolId;
  readonly nestingMode?: NestingMode;
  readonly customRenderers?: Readonly<Record<string, ShapeSvgRenderer>>;
  readonly customShapes?: readonly CustomShapeExtension[];
  readonly plugins?: readonly CanvasPlugin[] | undefined;
  readonly renderCustomOverlays?: (context: EditorOverlayContext) => readonly string[];
  readonly snapping?: boolean | SnapConfig | undefined;
  readonly aspectConstraintKey?: "shift" | "ctrl" | undefined;
  readonly toolbar?: boolean | ToolbarConfig | undefined;
  readonly interceptPointerDown?:
    | ((
        event: PointerEvent,
        context: {
          readonly world: Point;
          readonly screen: Point;
          readonly canvas: CanvasController;
          readonly doc: Document;
        },
      ) => boolean | void)
    | undefined;
  readonly onFallback?: (message: string) => void;
  readonly onDoubleClick?: ((shapeId: ShapeId) => void) | undefined;
  readonly onError?: ((error: unknown) => void) | undefined;
}

export interface SetDocumentOptions {
  readonly preserveHistory?: boolean | undefined;
}

export interface Editor {
  readonly container: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly canvas: CanvasController;
  getDocument(): Document;
  setDocument(doc: Document, options?: SetDocumentOptions): void;
  loadJson(json: string, options?: SetDocumentOptions): void;
  toJson(): string;
  toSvg(): string;
  setTextContent(id: ShapeId, content: string | null): void;
  setShapeStyle(
    id: ShapeId,
    style: {
      readonly fill?: string | null | undefined;
      readonly stroke?: string | null | undefined;
      readonly strokeWidth?: number | null | undefined;
      readonly fillStyle?: FillStyle | null | undefined;
    },
  ): void;
  setShapePluginData(id: ShapeId, pluginId: PluginId, data: unknown | null): void;
  bringToFront(ids?: readonly ShapeId[]): void;
  sendToBack(ids?: readonly ShapeId[]): void;
  bringForward(ids?: readonly ShapeId[]): void;
  sendBackward(ids?: readonly ShapeId[]): void;
  alignShapes(alignment: ShapeAlignment, ids?: readonly ShapeId[]): void;
  distributeShapes(axis: DistributeAxis, ids?: readonly ShapeId[]): void;
  execute(commands: Command | readonly Command[], options?: { record?: boolean }): void;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  getTool(): ToolId;
  setTool(tool: ToolId): void;
  getSelection(): readonly ShapeId[];
  select(id: ShapeId): void;
  selectMany(ids: readonly ShapeId[]): void;
  reconcileSelection(): void;
  clearSelection(): void;
  getCamera(): Camera;
  setCamera(camera: Camera): void;
  zoomIn(): void;
  zoomOut(): void;
  resetZoom(): void;
  subscribe(event: ControllerEvent, listener: () => void): () => void;
  registerCustomShape(extension: CustomShapeExtension): void;
  use(plugin: CanvasPlugin): () => void;
  getToolbarItems(): readonly ResolvedToolbarItem[];
  getCustomShape(kind: CustomShapeKind | string): CustomShapeExtension | undefined;
  getCustomShapes(): readonly CustomShapeExtension[];
  insertCustomShape(
    kind: CustomShapeKind,
    box: BoundingBox,
    options?: CustomShapeCreateOptions,
  ): Shape;
  render(): void;
  destroy(): void;
}
