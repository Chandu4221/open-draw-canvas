# @open-draw/canvas v1.0 Production-Grade Canvas Spec

**Status**: `ready-for-agent`

## Problem Statement

`@open-draw/canvas` (v0.10.0) has a solid immutable document model, spatial R-Tree, and SVG renderer, but lacks several core capabilities required for production diagramming and precision layout applications—especially when embedded into host products with custom workflows:

1. **Precision XY Graph-Paper & Snapping Gaps**: There is no world-space graph-paper grid or snap-to-grid solver. Existing magnetic shape snapping has bugs when resizing past the opposite edge (flipping) and does not snap the starting corner when drawing new shapes, nor does it re-evaluate `Alt`-bypass cleanly on pointer release.
2. **Missing Core Geometry & Layout Mechanics**: Shapes cannot be rotated, `Shift`-constrained aspect-ratio/square/45-degree sizing is missing, there are no alignment/distribution commands, and line shapes lack arrowheads and endpoint snapping.
3. **Missing Interactive Text Editing**: Double-clicking a text shape emits an event, but there is no built-in inline DOM text editor for direct on-canvas editing.
4. **Incomplete Plugin & Toolbar Extensibility**: Host applications cannot bundle custom tools, keyboard shortcuts, overlays, and toolbar actions into a single `CanvasPlugin`, nor can they opt into a configurable built-in toolbar backed by a headless toolbar descriptor.

## Solution

Upgrade `@open-draw/canvas` into a complete, production-grade, embeddable 2D vector canvas SDK while preserving zero external runtime dependencies (`dependencies: {}`) and framework-free DOM mounting:

- **Precision Grid & Unified Snap Engine**: Add an optional world-space graph-paper grid overlay and grid-snapping solver alongside shape-to-shape magnetic snapping (with shape alignment taking priority within threshold and grid snapping as fallback), and fix flipped-resize, draw-start, and `Alt`-release snapping bugs.
- **First-Class Rotation & Aspect-Ratio Constraints**: Add `rotation` (degrees around box center) to shapes with a rotation handle, local-space hit-testing, rotated-corner AABB spatial indexing, and SVG `rotate(...)` rendering; add `Shift`-constrained aspect-ratio, square/circle, and 45-degree line snapping during draw and resize.
- **Layout Commands & Line Arrowheads**: Add invertible `align` and `distribute` commands, plus arrowhead markers and endpoint-based snapping for line shapes.
- **Built-In Inline Text Editing**: Mount an auto-focused, zoom-aligned inline text overlay on double-click of text/labeled shapes with `Enter`/blur commit, `Escape` cancel, and full undo/redo support.
- **Unified `CanvasPlugin` & Configurable Toolbar**: Introduce a `CanvasPlugin` contract (`setup`, `teardown`, custom shapes, open custom tools, shortcuts, overlays, toolbar items) and an opt-in configurable toolbar (`toolbar: false` by default) backed by a headless `getToolbarItems()` descriptor API.

## User Stories

1. As a canvas user, I want to toggle a crisp world-space graph-paper grid background, so that I can visually judge coordinates and spacing on an XY plane.
2. As a canvas user, I want shapes to snap to configurable grid increments while drawing, moving, and resizing, so that layouts align to exact coordinate multiples.
3. As a canvas user, I want magnetic shape-to-shape alignment guides to take priority over grid snapping when near another shape's edge or center, so that I can align cleanly to off-grid shapes while still snapping to the grid everywhere else.
4. As a canvas user, I want to hold `Alt` to temporarily disable all snapping—including at the exact moment I release the pointer—so that I have fine-grained placement control.
5. As a canvas user, I want resizing a shape past its opposite edge (flipping) to snap the dragged edge accurately, so that alignment guides never jump to the anchored edge.
6. As a canvas user, I want the starting point of a newly drawn shape or line to snap to the grid or nearby shapes on pointer down, so that both corners of a drawn shape align cleanly.
7. As a canvas user, I want to hold `Shift` while drawing or resizing rectangles, ellipses, and custom shapes to lock aspect ratio (or produce a perfect square/circle), so that I can create proportional shapes effortlessly.
8. As a canvas user, I want to hold `Shift` while drawing a line to constrain its angle to 45-degree increments, so that I can draw perfectly horizontal, vertical, and diagonal lines.
9. As a canvas user, I want to rotate any rotatable shape via a rotation handle (with optional `Shift` 15-degree angle snapping), so that I can orient shapes freely on the canvas.
10. As a canvas user, I want rotated shapes to hit-test accurately on their rotated geometry and render cleanly in exported SVG, so that selection and export match what is on screen.
11. As a canvas user, I want to undo and redo shape rotations losslessly, so that rotation integrates with the transactional history stack.
12. As a canvas user, I want to align multiple selected shapes (`left`, `center`, `right`, `top`, `middle`, `bottom`) and distribute them evenly (`horizontal`, `vertical`) via editor methods and shortcuts, so that I can tidy up multi-shape layouts in one step.
13. As a canvas user, I want to configure start and end arrowheads on line shapes and snap to actual line endpoints, so that I can draw directional diagrams and flowcharts.
14. As a canvas user, I want to double-click a text shape to edit its content inline directly on the canvas (committing on blur or `Ctrl/Cmd+Enter` and canceling on `Escape`), so that text editing feels immediate and natural.
15. As a host application developer, I want to pass `plugins: [...]` or call `editor.use(plugin)` with a unified `CanvasPlugin` that bundles custom shapes, custom tools, keyboard shortcuts, SVG overlays, and toolbar items, so that I can extend the canvas cleanly for domain-specific projects.
16. As a host application developer, I want to register custom interactive tools beyond the built-in tool registry, so that plugins can introduce new pointer-driven drawing or editing modes.
17. As a host application developer, I want an opt-in configurable toolbar (`toolbar: false` by default, or `toolbar: true | ToolbarConfig`) with CSS-variable theming, position, and tool/plugin filtering, so that I can either use the built-in toolbar or keep my own custom UI.
18. As a host application developer, I want a headless `getToolbarItems()` API and subscription notifications, so that I can render a custom framework toolbar driven by the active tools, plugins, and selection state.

## Implementation Decisions

- **Layering & Zero Runtime Dependencies**: All capabilities are implemented strictly within the existing monorepo package boundaries (`contracts` -> `document`/`shapes`/`input` -> `renderer-svg` -> `canvas`) with zero external runtime dependencies.
- **Grid & Dual Snap Solver**:
  - `SnapConfig` expands to support `shapes` (boolean), `grid` (boolean | `{ size: number; showGrid?: boolean; subdivisions?: number }`), and `priority` (`"shapes-first" | "grid-first"`), defaulting to `"shapes-first"`.
  - Graph-paper grid rendering uses a zoom-aware SVG `<pattern>` in world space behind document shapes so pan/zoom transforms keep grid lines aligned to world coordinates.
  - Resize snapping derives the active dragged edge dynamically after handle flipping rather than relying on a static unflipped handle map.
  - Draw-mode snapping evaluates on `pointerdown` for `startWorld` as well as `pointermove`, and `pointerup` re-evaluates `Alt` modifier state before committing.
- **Rotation Model**:
  - `BaseShape` gains an optional finite `rotation?: number` (degrees, normalized to `(-180, 180]` or `[0, 360)`, defaulting to `0`).
  - `boundingBox` remains the unrotated local box; rotation pivots around the box center.
  - Document commands (`SetShapeRotation` or extended transform command) produce exact inverses for undo/redo.
  - Broad-phase R-Tree indexing computes the axis-aligned bounding box (AABB) of the four rotated corners, while narrow-phase hit-testing transforms the world pointer into the shape's unrotated local frame.
  - `CAPABILITIES` includes `rotatable` so shapes/extensions can opt in or out of rotation.
- **Modifier Constraints (`Shift` Default)**:
  - `Shift` constrains draw/resize to equal aspect ratio (square/circle when drawing, original aspect ratio when resizing) and 45-degree increments for lines, with an optional modifier-key override in `EditorOptions`.
  - `Ctrl`/`Cmd` remains reserved for shortcuts and group drill-down (`Ctrl+Click`).
- **Align, Distribute & Line Arrowheads**:
  - `Editor` exposes `alignShapes(alignment, ids?)` and `distributeShapes(axis, ids?)`, executing a single atomic multi-shape `MoveShapes` transaction so undo/redo reverts the entire layout operation at once.
  - `LineShape` supports optional `startArrow` and `endArrow` marker styles rendered via scoped SVG `<marker>` definitions in `defs`.
- **Inline Text Editing**:
  - Double-clicking a text shape (or pressing `Enter` on a selected text shape) mounts an absolute-positioned `<textarea>` synced to the shape's world-to-screen box and camera zoom, committing via `setTextContent` on blur/`Ctrl+Enter` and reverting on `Escape`.
- **Unified `CanvasPlugin` & Open Tool Registry**:
  - `ToolId` remains compatible with built-in `TOOLS` constants while allowing namespaced custom tool IDs (`"<scope>:<name>"`) registered by plugins.
  - `CanvasPlugin` provides `id`, optional `setup(editor)` returning an optional teardown function, `shapes`, `tools`, `actions`/`shortcuts`, `toolbarItems`, and `renderOverlays`.
  - Existing `customShapes` and `renderCustomOverlays` options continue to work unchanged.
- **Configurable Optional Toolbar**:
  - `EditorOptions.toolbar` defaults to `false` (no toolbar DOM created).
  - When enabled (`true` or `ToolbarConfig`), the editor mounts a lightweight, accessible, CSS-variable-styled toolbar overlay inside the container, configurable by position, included/excluded built-in items, and plugin-contributed items.
  - `editor.getToolbarItems()` exposes the resolved descriptor list for host apps building their own UI.

## Testing Decisions

- **Behavior-First Testing**: Tests assert observable external outcomes (document state, undo/redo reversibility, hit-test results, SVG output, DOM overlay/toolbar state, and emitted events) rather than internal helper calls.
- **Primary Test Seam**:
  - **Editor Integration Seam** (`createEditor` with simulated pointer/keyboard events, `getDocument()`, `toSvg()`, `getSelection()`, `getToolbarItems()`, and DOM assertions) for end-to-end verification of grid snapping, flipped resize, draw-start snap, `Shift` constraints, rotation handles, inline text editing, plugins, and optional toolbar behavior.
- **Pure Unit Seams**:
  - **Snap & Geometry Seam** (`computeSnap`, `computeHandleSnap`, `resolvePointerSnap`, `resizeBox`, `normalizeBox`) for edge-case math on grid + shape priority, flipped handles, rotation AABB, and `Shift` aspect-ratio math.
  - **Document & Renderer Seam** (`applyTransaction`, `undo`/`redo`, `documentToSvg`) for atomic align/distribute transactions, rotation command inversion, and SVG marker/transform output.
- **Prior Art**: Existing tests in `packages/canvas/src/editor.test.ts`, `packages/canvas/src/snap-solver.test.ts`, `packages/canvas/src/extension.test.ts`, and `packages/renderer-svg/src/renderer.test.ts`.
- **Full Gate**: Every slice must pass `pnpm check` (`format:check`, `lint`, `lint:deps`, `lint:naming`, `typecheck`, `test`, `build`).

## Out of Scope

- Full whiteboard application chrome (layers sidebar, property inspector panels, export dialogs, cloud sync, or multiplayer CRDTs).
- Smart auto-routing connectors that dynamically re-path around obstacles or stay bound to moving shapes (deferred to post-v1.0).
- Raster PNG/WebP canvas export helpers (SVG and JSON remain the canonical export formats).
- Arbitrary Bezier/pen-node editing after freehand creation.

## Further Notes

- All existing `AGENTS.md` invariants apply: zero external runtime dependencies, strict unidirectional package boundaries enforced by `dependency-cruiser`, finite coordinate validation, envelope limits, and multi-editor DOM/ID isolation.
