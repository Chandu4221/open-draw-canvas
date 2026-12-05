// Unified CanvasPlugin contract for extending shapes, tools, shortcuts, overlays, and toolbar items.
import type { PluginId, Point } from "@open-draw/contracts";
import type { Document } from "@open-draw/document";
import type { CanvasController } from "./create-canvas";
import type { Editor, EditorOverlayContext } from "./editor-types";
import type { CustomShapeExtension } from "./extension";
import type { CustomToolId, ToolId } from "./tools";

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
  readonly onPointerDown?: ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
  readonly onPointerMove?: ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
  readonly onPointerUp?: ((event: PointerEvent, context: PluginToolPointerContext) => boolean | void) | undefined;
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
