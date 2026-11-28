# @open-draw/canvas

A framework-free, batteries-included visual canvas and drawing SDK with **zero runtime dependencies**.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm version](https://img.shields.io/npm/v/@open-draw/canvas.svg)](https://www.npmjs.com/package/@open-draw/canvas)

---

## Features

- **Batteries-Included Editor**: Interactive SVG canvas mountable into any DOM container with built-in pointer gestures, keyboard shortcuts, undo/redo history, camera pan/zoom, and overlay previews.
- **Pure Interaction Controller**: Headless `createCanvas()` controller with pure finite state machine, spatial hit-testing, selection management, and camera transforms.
- **Built-in Shapes & Grouping**: First-class support for `rect`, `ellipse`, `line`, `pen-path`, `text`, and hierarchical `group` shapes with parent-relative coordinates.
- **Visual Z-Ordering**: Precise stacking order controls (`bringToFront`, `sendToBack`, `bringForward`, `sendBackward`) with lossless invertible transactions.
- **Sort-Tile-Recursive (STR) Spatial Indexing**: In-tree 2D R-Tree provides $O(\log N + K)$ point hit-testing, box-picking, and viewport culling across 20,000+ shapes.
- **Magnetic Alignment Snapping**: Live edge-to-edge and center-to-center snapping with counter-scaled SVG guide lines during translation and handle resizing.
- **Single Source of Truth**: Immutable document tree architecture with typed transactions and invertible commands for robust undo/redo.
- **Custom Shape Extension API**: Register domain-specific custom shapes with custom SVG rendering, geometric hit-testing, capability contracts, and graceful fallback support.
- **Multi-Editor Isolation**: Safely run multiple independent canvas editors on the same page with isolated state machines, pointer captures, ID generators, and history stacks.
- **Deterministic SVG Rendering**: Clean, predictable SVG markup generation with style fills (`none`, `subtle`, `solid`, `hatch`) and XML sanitization.
- **Full Document JSON Import/Export**: Native support for exporting, importing, and clipboard-pasting full OpenDraw document JSON payloads as well as shape subtrees.
- **Zero Runtime Dependencies**: Completely standalone (`dependencies: {}`). No external runtime packages.
- **Dual ESM / CommonJS**: Bundled dual ESM (`dist/index.js`) and CJS (`dist/index.cjs`) with rolled-up TypeScript declarations (`dist/index.d.ts`).

---

## Installation

```bash
npm install @open-draw/canvas
# or
pnpm add @open-draw/canvas
```

---

## Quick Start (Interactive Editor)

Mount a complete drawing editor into any HTML container element:

```ts
import { createEditor, TOOLS } from "@open-draw/canvas";

const container = document.getElementById("canvas-root")!;
const editor = createEditor(container);

// Select drawing tools
editor.setTool(TOOLS.drawRect);

// Listen to document and selection changes
editor.subscribe("documentChanged", () => {
  console.log("Document updated:", editor.getDocument());
});

// Control camera navigation
editor.zoomIn();
editor.zoomOut();
editor.resetZoom();

// Export standalone SVG markup
const svgMarkup = editor.toSvg();

// Clean up when unmounting
// editor.destroy();
```

---

## Headless Controller (`createCanvas`)

For custom engines, testing, or server-side usage without DOM:

```ts
import {
  createCanvas,
  createDocument,
  createRect,
  documentToSvg,
  parseShapeId,
} from "@open-draw/canvas";

const canvas = createCanvas();
const rectId = parseShapeId("rect-1");

const doc = createDocument([
  createRect(
    rectId,
    { x: 50, y: 50, width: 200, height: 100 },
    { fill: "#3b82f6", stroke: "#1e40af" },
  ),
]);

const svgString = documentToSvg(doc);
const hitShapeId = canvas.pickShape(doc, { x: 100, y: 80 });
```

---

## Custom Shape Extensions

Extend the canvas with custom shape kinds without modifying core commands:

```ts
import {
  CAPABILITIES,
  createEditor,
  parseCustomShapeKind,
  type CustomShapeExtension,
} from "@open-draw/canvas";

export const starExtension: CustomShapeExtension = {
  kind: parseCustomShapeKind("vendor:star"),
  label: "Vendor Star",
  capabilities: [CAPABILITIES.movable, CAPABILITIES.resizable],
  defaultDimensions: { width: 80, height: 80 },

  // Custom hit-test (e.g., diamond center check)
  hitTest: (box, shape, point) => {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const dx = Math.abs(point.x - cx) / (box.width / 2);
    const dy = Math.abs(point.y - cy) / (box.height / 2);
    return dx + dy <= 1.0;
  },

  // Pure SVG rendering function
  render: (shape, box) =>
    `<polygon points="${box.x + box.width / 2},${box.y} ${box.x + box.width},${box.y + box.height} ${box.x},${box.y + box.height}" fill="${shape.fill ?? "#ffd700"}" />`,

  // Validation hook (enforced on insert, document mount, and loadJson)
  validate: (shape) => {
    if (!shape.boundingBox || shape.boundingBox.width <= 0) {
      throw new Error("Invalid star dimensions");
    }
  },
};

// Register on editor initialization:
const editor = createEditor(container, {
  customShapes: [starExtension],
});

// Or register dynamically at runtime:
// editor.registerCustomShape(starExtension);

// Insert custom shape into document
editor.insertCustomShape(starExtension.kind, {
  x: 100,
  y: 100,
  width: 80,
  height: 80,
});
```

### Fallback Behavior

When a document containing custom shapes is loaded into an editor without the extension registered:

1. The renderer never crashes or throws.
2. It renders a neutral dashed placeholder box displaying the kind label (e.g. `[vendor:star]`).
3. An optional `onFallback` event is emitted.
4. When the extension is subsequently registered, the fallback placeholder seamlessly upgrades to full SVG rendering.

---

## Editor Options & API

### `EditorOptions`

| Option            | Type                               | Description                                                                                         |
| :---------------- | :--------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `instanceId`      | `string`                           | Instance identifier for clipPaths, defs, and multi-editor DOM isolation (auto-generated by default) |
| `document`        | `Document`                         | Initial document model (defaults to empty document)                                                 |
| `tool`            | `ToolId`                           | Active tool (defaults to `TOOLS.select`)                                                            |
| `customShapes`    | `readonly CustomShapeExtension[]`  | Custom shapes registered on mount                                                                   |
| `customRenderers` | `Record<string, ShapeSvgRenderer>` | Per-kind SVG render override functions                                                              |
| `snapping`        | `boolean \| SnapConfig`            | Magnetic alignment snapping options                                                                 |
| `nestingMode`     | `"containers-only" \| "off"`       | Nesting behavior when drawing over shapes (defaults to `"containers-only"`)                         |
| `onDoubleClick`   | `(shapeId: ShapeId) => void`       | Double-click callback hook                                                                          |
| `onFallback`      | `(msg: string) => void`            | Notification when an unregistered shape uses fallback rendering                                     |
| `onError`         | `(err: unknown) => void`           | Error boundary callback for gesture, listener, or command errors                                    |

### `Editor` Instance Methods

- **Document & History**: `getDocument()`, `setDocument(doc, opts?)`, `loadJson(json, opts?)`, `toJson()`, `toSvg()`, `execute(cmds)`, `undo()`, `redo()`, `canUndo()`, `canRedo()`
- **Tools & Selection**: `getTool()`, `setTool(tool)`, `getSelection()`, `select(id)`, `selectMany(ids)`, `clearSelection()`, `reconcileSelection()`
- **Camera Navigation**: `getCamera()`, `setCamera(cam)`, `zoomIn()`, `zoomOut()`, `resetZoom()`
- **Shape Modification**: `setTextContent(id, text)`, `setShapeStyle(id, style)`, `setShapePluginData(id, pluginId, data)`
- **Visual Z-Ordering**: `bringToFront(ids?)`, `sendToBack(ids?)`, `bringForward(ids?)`, `sendBackward(ids?)`
- **Extensions**: `registerCustomShape(ext)`, `getCustomShape(kind)`, `getCustomShapes()`, `insertCustomShape(kind, box, opts?)`
- **Lifecycle**: `render()`, `destroy()`, `subscribe(event, listener)`

---

## Architecture Principles

- **Document is Truth**: The document tree is immutable and canonical; mutations occur exclusively through typed transactions.
- **Camera is a Transform**: Pan and zoom transforms are viewport operations that never alter shape geometry coordinates.
- **Closed Registries**: Registries (`SHAPE_KINDS`, `COMMANDS`, `TOOLS`, `CAPABILITIES`, `FILL_STYLES`) provide strict, type-safe constants.
- **Spatial Acceleration**: Sort-Tile-Recursive (STR) R-Tree accelerates hit-testing, box-picking, and viewport culling.
- **Envelope Limits**: Defensive bounds protect against memory exhaustion (`MAX_DOCUMENT_SHAPE_COUNT = 10,000`, `MAX_PEN_PATH_POINTS = 2,000`, `MAX_DOCUMENT_BYTE_SIZE = 10MB`).
- **Multi-Editor Isolation**: Fully independent gesture controllers, history stacks, ID generators, and event listeners.

---

## License

MIT © Chandra Shekhar
