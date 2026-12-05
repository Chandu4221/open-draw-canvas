// Configurable opt-in toolbar and headless toolbar item descriptor.
import type {
  Editor,
  ResolvedToolbarItem,
  ToolbarConfig,
  ToolbarItemDescriptor,
  ToolbarPosition,
} from "./editor-types";
import { TOOLS } from "./tools";

const DEFAULT_BUILTIN_ITEMS: readonly ToolbarItemDescriptor[] = [
  { id: TOOLS.select, label: "Select", kind: "tool", toolId: TOOLS.select },
  { id: TOOLS.drawRect, label: "Rectangle", kind: "tool", toolId: TOOLS.drawRect },
  { id: TOOLS.drawEllipse, label: "Ellipse", kind: "tool", toolId: TOOLS.drawEllipse },
  { id: TOOLS.drawLine, label: "Line", kind: "tool", toolId: TOOLS.drawLine },
  { id: TOOLS.drawPenPath, label: "Pen", kind: "tool", toolId: TOOLS.drawPenPath },
  { id: TOOLS.drawText, label: "Text", kind: "tool", toolId: TOOLS.drawText },
  {
    id: "undo",
    label: "Undo",
    kind: "action",
    onClick: (ed) => {
      ed.undo();
    },
  },
  {
    id: "redo",
    label: "Redo",
    kind: "action",
    onClick: (ed) => {
      ed.redo();
    },
  },
];

export function resolveToolbarItems(
  editor: Editor,
  pluginItems: readonly ToolbarItemDescriptor[],
  config?: boolean | ToolbarConfig | undefined,
): readonly ResolvedToolbarItem[] {
  const cfg = typeof config === "object" ? config : undefined;
  const includeSet = cfg?.include ? new Set(cfg.include) : null;
  const excludeSet = cfg?.exclude ? new Set(cfg.exclude) : null;
  const activeTool = editor.getTool();

  const all = [...DEFAULT_BUILTIN_ITEMS, ...pluginItems];
  const resolved: ResolvedToolbarItem[] = [];

  for (const item of all) {
    if (includeSet && !includeSet.has(item.id)) continue;
    if (excludeSet && excludeSet.has(item.id)) continue;

    const active = item.isActive
      ? item.isActive(editor)
      : item.kind === "tool" && item.toolId !== undefined
        ? activeTool === item.toolId
        : false;
    const disabled =
      item.id === "undo" ? !editor.canUndo() : item.id === "redo" ? !editor.canRedo() : false;

    const trigger = (): void => {
      if (item.onClick) {
        item.onClick(editor);
      } else if (item.kind === "tool" && item.toolId !== undefined) {
        editor.setTool(item.toolId);
      }
    };

    resolved.push({
      id: item.id,
      label: item.label,
      kind: item.kind,
      toolId: item.toolId,
      icon: item.icon,
      active,
      disabled,
      trigger,
    });
  }

  return resolved;
}

export interface ToolbarDomHandle {
  readonly sync: () => void;
  readonly destroy: () => void;
}

export function mountToolbarDom(
  container: HTMLElement,
  getItems: () => readonly ResolvedToolbarItem[],
  config?: boolean | ToolbarConfig | undefined,
): ToolbarDomHandle {
  const cfg = typeof config === "object" ? config : undefined;
  const position: ToolbarPosition = cfg?.position ?? "top";

  if (container.style && (!container.style.position || container.style.position === "static")) {
    container.style.position = "relative";
  }

  const root = document.createElement("div");
  const extraClass = cfg?.className ? ` ${cfg.className}` : "";
  root.className = `od-toolbar${extraClass}`;
  root.setAttribute("class", `od-toolbar${extraClass}`);
  root.setAttribute("role", "toolbar");
  root.setAttribute("aria-label", "Canvas toolbar");
  root.setAttribute("data-position", position);

  const isVertical = position === "left" || position === "right";
  const posCss =
    position === "bottom"
      ? "bottom:12px;left:50%;transform:translateX(-50%);"
      : position === "left"
        ? "left:12px;top:50%;transform:translateY(-50%);"
        : position === "right"
          ? "right:12px;top:50%;transform:translateY(-50%);"
          : "top:12px;left:50%;transform:translateX(-50%);";

  root.style.cssText = [
    "position:absolute",
    posCss,
    `display:flex;flex-direction:${isVertical ? "column" : "row"}`,
    "gap:4px",
    "padding:4px 6px",
    "border-radius:8px",
    "background:var(--od-toolbar-bg, #ffffff)",
    "border:1px solid var(--od-toolbar-border, #e2e8f0)",
    "box-shadow:var(--od-toolbar-shadow, 0 2px 8px rgba(0,0,0,0.08))",
    "z-index:20",
  ].join(";");

  const buttonEntries: Array<{ btn: HTMLButtonElement; cleanup: () => void }> = [];

  const clearButtons = (): void => {
    for (const entry of buttonEntries) {
      entry.cleanup();
      if (typeof container.removeChild === "function" && root.children) {
        // Detach via root
      }
    }
    buttonEntries.length = 0;
    root.innerHTML = "";
  };

  const sync = (): void => {
    clearButtons();
    const items = getItems();
    for (const item of items) {
      const btn = document.createElement("button");
      btn.setAttribute("type", "button");
      btn.setAttribute("data-toolbar-id", item.id);
      btn.setAttribute("aria-label", item.label);
      btn.setAttribute("aria-pressed", item.active ? "true" : "false");
      if (item.disabled) {
        btn.setAttribute("disabled", "true");
      }
      btn.textContent = item.label;
      btn.style.cssText = [
        "padding:4px 8px",
        "border-radius:6px",
        "border:none",
        `background:${item.active ? "var(--od-toolbar-active-bg, #2563eb)" : "transparent"}`,
        `color:${item.active ? "var(--od-toolbar-active-fg, #ffffff)" : "var(--od-toolbar-fg, #1e293b)"}`,
        `opacity:${item.disabled ? "0.4" : "1"}`,
        `cursor:${item.disabled ? "not-allowed" : "pointer"}`,
        "font-size:12px",
        "font-family:sans-serif",
      ].join(";");

      const onClick = (evt: Event): void => {
        evt.preventDefault?.();
        if (!item.disabled) {
          item.trigger();
        }
      };
      btn.addEventListener("click", onClick);
      root.appendChild(btn);
      buttonEntries.push({
        btn,
        cleanup: () => btn.removeEventListener("click", onClick),
      });
    }
  };

  sync();
  container.appendChild(root);

  return {
    sync,
    destroy: () => {
      clearButtons();
      if (typeof root.remove === "function") {
        root.remove();
      } else if (typeof container.removeChild === "function") {
        try {
          container.removeChild(root);
        } catch {
          // Already detached
        }
      }
    },
  };
}
