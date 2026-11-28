# OpenDraw Canvas SDK (`@open-draw/canvas`)

A framework-free, batteries-included visual canvas and drawing SDK with **zero runtime dependencies**.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![npm version](https://img.shields.io/npm/v/@open-draw/canvas.svg)](https://www.npmjs.com/package/@open-draw/canvas)

---

## Features

- **Batteries-Included Editor**: Interactive SVG canvas mountable into any DOM container with built-in pointer gestures, keyboard shortcuts, undo/redo history, camera pan/zoom, and overlay previews.
- **Single Source of Truth**: Strict document-model architecture with typed transactions and invertible commands (undo/redo).
- **Built-in Shapes & Grouping**: First-class support for rectangles, ellipses, lines, pen paths, text, and hierarchical groups with parent-relative coordinates.
- **Visual Z-Ordering**: Full stacking order management (`bringToFront`, `sendToBack`, `bringForward`, `sendBackward`) with lossless invertible transactions.
- **Sort-Tile-Recursive (STR) Spatial Indexing**: In-tree 2D R-Tree provides $O(\log N + K)$ point hit-testing, marquee box-picking, and viewport culling across 20,000+ shapes.
- **Magnetic Alignment Snapping**: Live edge-to-edge and center-to-center snapping with counter-scaled SVG guide lines during translation and handle resizing.
- **Custom Shape Extension API**: Register domain-specific custom shapes with custom SVG rendering, geometric hit-testing, capability contracts, and graceful fallback support.
- **Deterministic Pure SVG Rendering**: High-fidelity, clean vector SVG generation directly from document state with style fill options (`none`, `subtle`, `solid`, `hatch`) and XML sanitization.
- **Zero Runtime Dependencies**: The published package bundles its internal primitives and carries `dependencies: {}`.
- **Framework Agnostic**: Pure TypeScript controller and editor; mounts directly to any DOM container (React, Vue, Svelte, or vanilla JS).

---

## Architecture & Packages

This repository is organized as a multi-package monorepo managed with `pnpm` and `turbo`. The internal packages establish strict architectural boundaries:

| Package                       | Role                                                                                             | Dependencies                                    |
| :---------------------------- | :----------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| **`@open-draw/contracts`**    | Branded IDs, closed constants, capabilities, envelope limits, spatial types                      | Zero dependencies                               |
| **`@open-draw/document`**     | Immutable document tree, transactional command engine, undo/redo history                         | `@open-draw/contracts`                          |
| **`@open-draw/shapes`**       | Built-in shape geometry and hit testing (`rect`, `ellipse`, `line`, `pen-path`, `text`, `group`) | `@open-draw/contracts`                          |
| **`@open-draw/input`**        | Keyboard event bindings, tool registry, action definitions                                       | `@open-draw/contracts`                          |
| **`@open-draw/renderer-svg`** | Deterministic SVG rendering engine, selection overlays, style fills                              | `@open-draw/contracts`, `@open-draw/document`   |
| **`@open-draw/canvas`**       | Standalone SDK facade, DOM editor, headless controller, FSM, spatial index, snapping             | Bundles all above packages (`dependencies: {}`) |

Cross-package dependency boundaries are strictly enforced via `dependency-cruiser`.

---

## Installation

```bash
npm install @open-draw/canvas
# or
pnpm add @open-draw/canvas
```

---

## Quick Start

```ts
import { createEditor, TOOLS } from "@open-draw/canvas";

const container = document.getElementById("canvas-container")!;
const editor = createEditor(container, {
  tool: TOOLS.select,
});

// Change active tool
editor.setTool(TOOLS.drawRect);

// Listen to document changes
editor.subscribe("documentChanged", () => {
  console.log("Current document:", editor.getDocument());
});

// Export standalone SVG markup
const svg = editor.toSvg();
```

For custom engines or server-side usage without DOM:

```ts
import {
  createCanvas,
  createDocument,
  createRect,
  documentToSvg,
  parseShapeId,
} from "@open-draw/canvas";

const canvas = createCanvas();
const doc = createDocument([
  createRect(parseShapeId("rect-1"), { x: 50, y: 50, width: 200, height: 100 }),
]);

const svg = documentToSvg(doc);
const hitId = canvas.pickShape(doc, { x: 100, y: 80 });
```

---

## Development & Verification

```bash
pnpm install
pnpm format:check
pnpm lint
pnpm lint:deps
pnpm lint:naming
pnpm typecheck
pnpm test
pnpm build
```

Or run all verification gates at once:

```bash
pnpm check
```

---

## Contributor & Agent Rules

See [AGENTS.md](AGENTS.md) for architectural constraints, document invariants, envelope limits, and operational rules governing both AI agents and human contributors.

---

## License

MIT © Chandra Shekhar
