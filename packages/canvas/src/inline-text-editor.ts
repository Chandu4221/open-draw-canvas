// Inline DOM textarea overlay for editing text shapes directly on the canvas.
import type { BoundingBox, ShapeId } from "@open-draw/contracts";
import { worldToScreen, type Camera } from "./camera";

export interface InlineTextEditOptions {
  readonly container: HTMLElement;
  readonly shapeId: ShapeId;
  readonly box: BoundingBox;
  readonly camera: Camera;
  readonly initialText: string;
  readonly onCommit: (shapeId: ShapeId, text: string) => void;
  readonly onCancel?: (() => void) | undefined;
}

export interface InlineTextEditorHandle {
  readonly close: (commit: boolean) => void;
}

export function mountInlineTextEditor(options: InlineTextEditOptions): InlineTextEditorHandle {
  const { container, shapeId, box, camera, initialText, onCommit, onCancel } = options;
  const topLeft = worldToScreen(camera, { x: box.x, y: box.y });
  const screenWidth = Math.max(40, box.width * camera.zoom);
  const screenHeight = Math.max(24, box.height * camera.zoom);

  const textarea = document.createElement("textarea");
  textarea.className = "od-inline-text-editor";
  textarea.setAttribute("class", "od-inline-text-editor");
  textarea.setAttribute("aria-label", "Edit text");
  textarea.value = initialText;

  if (container.style && (!container.style.position || container.style.position === "static")) {
    container.style.position = "relative";
  }

  textarea.style.cssText = [
    "position:absolute",
    `left:${topLeft.x}px`,
    `top:${topLeft.y}px`,
    `width:${screenWidth}px`,
    `height:${screenHeight}px`,
    `font-size:${Math.max(10, 14 * camera.zoom)}px`,
    "font-family:sans-serif",
    "padding:2px 4px",
    "margin:0",
    "border:1px solid var(--od-selection-stroke, #2563eb)",
    "background:var(--od-inline-text-bg, rgba(255,255,255,0.95))",
    "color:inherit",
    "resize:none",
    "outline:none",
    "box-sizing:border-box",
    "z-index:10",
  ].join(";");

  let closed = false;

  const cleanup = (): void => {
    textarea.removeEventListener("keydown", onKeyDown);
    textarea.removeEventListener("blur", onBlur);
    if (typeof textarea.remove === "function") {
      textarea.remove();
    } else if (typeof container.removeChild === "function") {
      try {
        container.removeChild(textarea);
      } catch {
        // Already detached
      }
    }
  };

  const close = (commit: boolean): void => {
    if (closed) return;
    closed = true;
    const nextValue = textarea.value;
    cleanup();
    if (commit) {
      if (nextValue !== initialText) {
        onCommit(shapeId, nextValue);
      }
    } else {
      onCancel?.();
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  };

  const onBlur = (): void => {
    close(true);
  };

  textarea.addEventListener("keydown", onKeyDown);
  textarea.addEventListener("blur", onBlur);
  container.appendChild(textarea);
  try {
    textarea.focus();
    if (typeof textarea.select === "function") {
      textarea.select();
    }
  } catch {
    // Non-DOM test environments
  }

  return { close };
}
