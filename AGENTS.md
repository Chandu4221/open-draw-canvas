# OpenDraw Canvas — Agent Operating Rules

Operational rules and architectural constraints for agents and engineers working on `@open-draw/canvas`.

---

## 1. Core Identity & Mandate

`@open-draw/canvas` is a framework-free, batteries-included visual canvas and drawing SDK with **zero runtime dependencies** (`dependencies: {}`).

- **Pure 2D Vector Canvas**: The system models a 2D spatial graph of vector shapes (`rect`, `ellipse`, `line`, `pen-path`, `text`, `group`, and extensible custom shapes).
- **Zero Runtime Dependencies**: All internal libraries are workspace packages bundled at build time via `tsup`. Never introduce an external runtime npm dependency to `@open-draw/canvas` or any workspace package.
- **Framework Agnostic**: The core controller is pure TypeScript and mounts directly to any standard HTML/SVG DOM container element without framework bindings.
- **Headless Core**: Document operations, history, validation, and spatial index logic operate cleanly in headless Node/worker environments without requiring DOM globals.

---

## 2. Package Boundaries & Layering

The monorepo enforces strict unidirectional dependency boundaries via `dependency-cruiser`. Never introduce circular or upward dependencies:

```
@open-draw/contracts          (leaf: zero dependencies)
      │
      ├───► @open-draw/document     (depends only on contracts)
      ├───► @open-draw/shapes       (depends only on contracts)
      ├───► @open-draw/input        (depends only on contracts)
      │
      └───► @open-draw/renderer-svg (depends on contracts, document)
                  │
                  ▼
            @open-draw/canvas       (facade: bundles internal packages)
```

1. **`@open-draw/contracts`**: Branded IDs (`ShapeId`, `ToolId`), constants (`SHAPE_KINDS`, `COMMANDS`, `TOOLS`, `CAPABILITIES`, `FILL_STYLES`), and envelope limits. No runtime dependencies.
2. **`@open-draw/document`**: Immutable document tree, transactional command engine, undo/redo history, and tree hierarchy validation.
3. **`@open-draw/shapes`**: Built-in 2D shape geometry definitions, bounding box logic, and geometric hit-testing.
4. **`@open-draw/input`**: Keyboard bindings, tool registration, and action definitions.
5. **`@open-draw/renderer-svg`**: Deterministic SVG rendering, XML sanitization, and fill style resolution.
6. **`@open-draw/canvas`**: Public SDK, interactive DOM editor, finite state machine, 2D R-Tree spatial indexing, and alignment snapping.

Cross-package imports must always target package entrypoints (`@open-draw/<package>`), never internal `src/` paths.

---

## 3. Spatial Coordinate & Document Model

The canvas maintains a strict separation between **World Coordinates** and **Screen Coordinates**:

- **World Space**: The canonical 2D infinite graph space. Shape bounding boxes and points are defined in world coordinates.
- **Screen Space**: Viewport pixel coordinates on the user's screen.
- **Camera as Projection**: Pan (`camera.x`, `camera.y`) and zoom (`camera.zoom`) are pure projection transforms applied at the SVG root via `transform="translate(x, y) scale(zoom)"`. Camera movement **never** modifies shape coordinates.
- **Parent-Relative Coordinates**: Child shapes inside containers or groups store bounding boxes relative to their parent container. World coordinates are computed by traversing the ancestor chain.
- **Spatial Indexing**: An in-tree 2D R-Tree (Sort-Tile-Recursive bulk loaded) accelerates hit-testing, box-picking, and viewport culling. Transactions update the spatial index incrementally ($O(K)$) by dirtying only mutated shapes and their ancestor chains.
- **Magnetic Snapping**: Center-to-center and edge-to-edge alignment guides snap shapes during drag and resize gestures within a 5px magnetic threshold (`SNAP_TOLERANCE_PX`), drawing counter-scaled SVG guide lines.

---

## 4. Document Invariants & Command Architecture

The document model is strictly immutable and command-driven:

1. **Zero Direct Mutation**: Never mutate shape objects or `document.shapes` directly. State transitions must occur through `applyCommand` or `applyTransaction`.
2. **Deterministic Inversion**: Every document command (`CreateShape`, `DeleteShape`, `MoveShapes`, `SetShapeBoundingBox`, `ReorderShapes`, `ReparentShape`, `SetShapeStyle`, `SetShapeContent`, `SetShapeLabel`, `SetShapePluginData`) produces an exact inverse command.
3. **History Safety**: The undo/redo history stack protects against poisoned state. If an inverse command fails during undo/redo, the invalid transaction is popped from history to unwedge the editor.
4. **Finite Coordinates**: Every coordinate, dimension, and point must be a finite number (`Number.isFinite()`). `NaN`, `Infinity`, or `-Infinity` are strictly rejected at the command boundary.

---

## 5. Defensive Boundaries & Envelope Limits

Protect the canvas against memory exhaustion, prototype pollution, and malformed inputs:

- **Shape Limit**: Maximum 10,000 shapes per document (`MAX_DOCUMENT_SHAPE_COUNT = 10_000`).
- **Freehand Points Limit**: Maximum 2,000 points per pen path (`MAX_PEN_PATH_POINTS = 2_000`).
- **Coordinate Envelope**: Absolute coordinates must remain within `MAX_COORDINATE_BOUND = 1_000_000`.
- **Payload Size**: Maximum document JSON serialization size is 10MB (`MAX_DOCUMENT_BYTE_SIZE = 10 * 1024 * 1024`).
- **Prototype Pollution Guard**: Block `__proto__`, `constructor`, and `prototype` keys when parsing untrusted JSON.
- **XML Sanitization**: Strip XML 1.0 disallowed control characters (`\x00-\x08`, `\x0B-\x0C`, `\x0E-\x1F`, `\x7F`) from all text and label exports to ensure well-formed SVG.

---

## 6. Interaction State Machine & Gestures

User interaction is governed by a strict Finite State Machine (`CanvasMachine`):

- **Active States**: `idle`, `pointingShape`, `draggingShape`, `resizingShape`, `pointingHandle`, `drawingShape`, `selecting`, `panning`.
- **Primary Pointer Isolation**: Gestures lock to the initiating pointer ID (`pointerId`). Secondary pointer events (e.g. secondary touches on touchscreens) are ignored during an active gesture to prevent multi-pointer race conditions.
- **Drag Deadband**: Pointer movement below 3px (`DRAG_THRESHOLD_PX = 3`) is treated as a click or selection, not a drag, preventing accidental zero-delta undo steps.
- **Multi-Editor Isolation**: Multiple editor instances on the same page operate with isolated state machines, separate shape ID sequences, scoped event listeners, and distinct clipPath defs.

---

## 7. Custom Shape Extension Protocol

Custom shapes extend the canvas without modifying core commands or types:

- **Extension Contract**: Custom shapes register via `CustomShapeExtension` implementing `kind`, `capabilities`, `render(shape, box)`, `hitTest(box, shape, point)`, and optional `validate(shape)`.
- **Capability Contracts**: Standard capabilities (`CAPABILITIES.movable`, `CAPABILITIES.resizable`, `CAPABILITIES.container`, etc.) drive gesture behavior generically.
- **Graceful Fallback**: If an editor encounters an unregistered custom shape kind, it renders a neutral dashed placeholder box displaying the kind label. It **never** throws or crashes the canvas. When the extension is registered, the shape immediately renders normally.

---

## 8. Verification & Engineering Discipline

Every change must pass the full verification gate before being considered complete:

```bash
pnpm check
```

`pnpm check` executes:

1. `pnpm format:check` — Prettier code and markdown formatting.
2. `pnpm lint` — ESLint validation across all workspace packages.
3. `pnpm lint:deps` — Dependency Cruiser architectural boundary verification.
4. `pnpm lint:naming` — Strict kebab-case package, folder, and file naming check.
5. `pnpm typecheck` — TypeScript compiler verification across all packages.
6. `pnpm test` — Vitest test suites across all packages.
7. `pnpm build` — Tsup bundle generation (ESM, CJS, and DTS).

### Verification Rules

- **Never skip or weaken assertions**: Never alter or disable existing test assertions to force a passing build.
- **Always run verification**: Never claim a change is verified without executing `pnpm check`.
- **Zero test degradation**: Every bugfix or new feature must include corresponding automated unit or integration tests.
- **Clean Documentation**: Keep documentation strictly focused on current canvas capabilities (`v0.10.0`). Never introduce internal development task codes, ADR tags, or obsolete requirement markers.
