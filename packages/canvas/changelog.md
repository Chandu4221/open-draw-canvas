# @open-draw/canvas Changelog

All notable changes to the `@open-draw/canvas` package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.11.0] - 2026-12-05

### Added

- **XY Graph-Paper Grid & Dual Snapping**: Added zoom-aware world-space SVG `<pattern>` grid rendering (`renderGridToSvg`) and snap-to-grid solver with independent `shapes` / `grid` toggles and `"shapes-first"` / `"grid-first"` priority.
- **Modifier Geometric Constraints**: Added `Shift` (configurable via `aspectConstraintKey`) constraints for 1:1 squares/circles, 45° lines, and aspect-ratio-preserving resizes.
- **First-Class Shape Rotation**: Added optional `rotation` (degrees around box center) on `BaseShape`, `CAPABILITIES.rotatable`, invertible `SetShapeRotation` command, rotation handle with `Shift` 15° snapping, rotated resize handle picking, local-space hit-testing, rotated-corner AABB R-Tree indexing, and SVG `rotate(angle cx cy)` rendering.
- **Align & Distribute Layout Commands**: Added `alignShapes()` (`left`, `center`, `right`, `top`, `middle`, `bottom`) and `distributeShapes()` (`horizontal`, `vertical`) executing as atomic undoable transactions.
- **Line Arrowheads & Endpoint Snapping**: Added `startArrow` / `endArrow` (`none`, `triangle`, `open`) with instance-scoped SVG `<marker>` definitions, plus actual line endpoint snap targets.
- **Built-In Inline Text Editing**: Added zoom-aligned inline `<textarea>` overlay on double-click or `Enter` for text shapes (`Ctrl/Cmd+Enter` or blur commits, `Escape` cancels).
- **Unified `CanvasPlugin` & Open Tool Registry**: Added namespaced `CustomToolId` (`parseCustomToolId`) and `CanvasPlugin` (`plugins`, `editor.use(plugin)`) bundling custom shapes, tools, shortcuts, overlays, and toolbar descriptors with teardown hooks.
- **Opt-In Configurable Toolbar**: Added `toolbar?: boolean | ToolbarConfig` (off by default) backed by headless `editor.getToolbarItems()`.

### Fixed

- **Pointer Snapping**: Fixed flipped-resize handle snapping via `flipHandle`, draw-start corner snapping on `pointerdown`, and live `Alt` bypass re-evaluation on `pointerup`.

## [0.10.0] - 2026-11-18

### Changed / Breaking

- **Standalone 2D Vector Substrate (Purity Decoupling)**:
  - Completely stripped all Studio wireframing and responsive concepts (`DeviceType`, `DEVICE_TYPES`, `meta.order`, `meta.hiddenOn`, `SetShapeHiddenOn`, `SetShapeOrder`, and `SetRootStyle`).
  - Removed hardcoded `page` and `section` shape kinds in favor of capability-driven containment (`CAPABILITIES.container`).
  - Removed hardcoded wireframe style presets from contracts in favor of pure 2D vector style render registries.
  - Simplified `ShapeMeta` to a clean generic dictionary with namespaced plugin data isolation (`shape.meta.pluginData`) for external domain plugins.
  - Shapes live directly under `ROOT_ID` (`canvas:root`) by default.
  - Removed orphaned `crayon` style profile from `@open-draw/renderer-svg`; custom rendering styles are now purely driven via `options.customRenderers`.

### Added

- **Standard Group Shape (`group`)**: Added native `group` shape (`GROUP_KIND`, `GROUP_CAPABILITIES = [container, resizable, movable]`, `createGroup()`, and `hitTestGroup()`) with support for hierarchical grouping (`Ctrl+G`), ungrouping (`Ctrl+Shift+G`), and parent-local coordinate containment.
- **First-Class Z-Ordering System**: Added `ReorderShapes` command to document core with lossless exact inverse permutations for `bringToFront`, `sendToBack`, `bringForward`, `sendBackward`, and arbitrary `setOrder`. Exposed public methods on `Editor` (`bringToFront`, `sendToBack`, `bringForward`, `sendBackward`), registered action IDs in `@open-draw/input`, and bound default keyboard shortcuts (`Ctrl+]`, `Ctrl+[`, `Ctrl+Shift+]`, `Ctrl+Shift+[`).
- **Decoupled Container Capability**: Added `CAPABILITIES.container` ("container") to contracts and decoupled shape reparenting and drag/draw drop targets from application-specific metadata.
- **Envelope Limits & Prototype Pollution Defense**: Added `MAX_DOCUMENT_SHAPE_COUNT` (10,000), `MAX_PEN_PATH_POINTS` (2,000), and `MAX_DOCUMENT_BYTE_SIZE` (10MB) envelope limits with typed error factories (`documentShapeCountExceeded`, `documentSizeExceeded`). Enforced prototype pollution guards (`"__proto__"`, `"constructor"`) and coordinate bounds clamping (`MAX_COORDINATE_BOUND`).
- **Incremental Validation During Transactions**: `createDocumentFromMap` supports `validateOnlyIds` to validate only mutated shapes and their ancestor chains in $O(K)$ time during 60fps gestures instead of full document tree scans.

### Fixed

- **History Stack Poisoning Protection**: Wrapped `applyTransaction` in `undo()` and `redo()` with automatic transaction eviction on failure (e.g. if targeted shapes were deleted or modified via external `setDocument({ preserveHistory: true })`), preventing the undo stack from becoming permanently wedged.
- **Error Visibility & Fallback Handling**: Provided default `console.error` fallback for `onError` across editor pointer, keyboard, and transaction error boundaries, ensuring unhandled exceptions are never silently dropped.
- **Move Command Validation**: Guarded `moveShapes` command against `NaN` and non-finite `dx`/`dy` inputs to prevent coordinate corruption and serialization crashes.
- **Plugin Data Validation**: Enforced JSON-serializability validation for `setShapePluginData` and shape meta parsing to prevent runtime serialization failures.
- **XML 1.0 Control Character Sanitization**: Sanitized disallowed XML 1.0 control characters (`\x00-\x08`, `\x0B-\x0C`, `\x0E-\x1F`, `\x7F`) in SVG text escaping.
- **Spatial Index Incremental Tree Updates**: Updated `findIncrementalSpatialChanges` to properly expand descendants for any parent container (including custom containers) rather than relying on a hardcoded set.
- **Release Hygiene**: Added `LICENSE` file to package distribution and enabled `--provenance` in GitHub Actions npm publishing workflow.

## [0.9.5] - 2026-11-18

### Changed / Breaking

- **Standalone 2D Vector Substrate (Purity Decoupling)**:
  - Completely stripped all Studio wireframing and responsive concepts (`DeviceType`, `DEVICE_TYPES`, `meta.order`, `meta.hiddenOn`, `SetShapeHiddenOn`, `SetShapeOrder`, and `SetRootStyle`).
  - Removed hardcoded `page` and `section` shape kinds in favor of capability-driven containment (`CAPABILITIES.container`).
  - Removed hardcoded wireframe style presets from contracts in favor of pure 2D vector style render registries.
  - Simplified `ShapeMeta` to a clean generic dictionary with namespaced plugin data isolation (`shape.meta.pluginData`) for external domain plugins.
  - Shapes live directly under `ROOT_ID` (`canvas:root`) by default.

### Added

- **Standard Group Shape (`group`)**: Added native `group` shape with support for hierarchical grouping (`Ctrl+G`), ungrouping (`Ctrl+Shift+G`), and parent-local coordinate containment.
- **First-Class Z-Ordering System**: Added `ReorderShapes` command to document core with lossless exact inverse permutations for `bringToFront`, `sendToBack`, `bringForward`, `sendBackward`. Exposed public methods on `Editor` and bound default keyboard shortcuts (`Ctrl+]`, `Ctrl+[`, `Ctrl+Shift+]`, `Ctrl+Shift+[`).
- **Decoupled Container Capability**: Added `CAPABILITIES.container` ("container") to contracts and decoupled shape reparenting and drag/draw drop targets from application-specific metadata.
- **Envelope Limits & Prototype Pollution Defense**: Added `MAX_DOCUMENT_SHAPE_COUNT` (10,000), `MAX_PEN_PATH_POINTS` (2,000), and `MAX_DOCUMENT_BYTE_SIZE` (10MB) envelope limits with typed error factories. Enforced prototype pollution guards and coordinate bounds clamping.
- **Lossless Freehand & Line Scaling**: Preserved original point distributions (`pointsSnapshot`) in `setShapeBoundingBox` commands for pen-path and line geometries across scaling and undo/redo cycles.

### Fixed

- **Studio Boundary Purification**: Completely removed Studio-specific root-chip APIs from canvas controller and purged `"chipId"` from reserved custom data keys; deprecated `setShapeOrder` in favor of visual z-ordering.
- **Safe Multi-Editor Isolation by Default**: Auto-generates instance IDs when omitted, scopes shape ID generator seeds per instance, and isolates global keyboard shortcuts to the active focused editor.
- **Pen Gesture Decimation & Error Boundary**: Downsamples points exceeding `MAX_PEN_PATH_POINTS` during gestures, and routes gesture commit exceptions through optional `onError` callback without crashing DOM event listeners.
- **Stale Paste Prevention & External Clipboard Safety**: Prevents falling back to stale in-memory clipboard data when system clipboard contains external non-OpenDraw content.
- **Coordinate Bounds Enforcement Across Gestures**: Clamped world coordinates and relative bounds across draw and reparent gesture pipelines.
- **FSM Exhaustiveness & Resiliency**: Guaranteed finite state machine transitions fallback cleanly to current state on unhandled events, preventing undefined transitions.
- **Snap Solver Allocation Overhead**: Cached shape child hierarchy during active gestures, eliminating full tree allocations on every 60fps pointermove event.
- **Incremental Spatial Index Updates**: Bypassed unconditional spatial index invalidations on pure non-structural moves/resizes, enabling sub-millisecond STR spatial index updates.
- **TypeScript NodeNext Dual Declaration Packaging**: Properly mapped `./dist/index.d.ts` for ESM and `./dist/index.d.cts` for CommonJS in package exports.
- **Hygiene & Security Guards**: Re-exported `escapeXml` from `@open-draw/renderer-svg`, added prototype pollution guards to `customData`, and fail loudly with typed `CanvasError` on unregistered custom shape insertion.

## [0.9.4] - 2026-11-16

### Added

- **Spatial Relationships & Alignments**: Pure functions `deriveSpatialRelationships` and `deriveDocumentSpatialMap` calculating directional positioning (`leftOf`, `rightOf`, `above`, `below`), edge and centerline alignments within tolerance (`aligns: { left, right, top, bottom, centerX, centerY }`), and frame-breaking overlay detection (`overlaps`).
- **Relative Parent Geometry**: `deriveRelativeParentGeometry` computing exact parent-relative coordinate ratios (`widthRatio`, `heightRatio`, `xRatio`, `yRatio`).
- **Z-Index Metrics**: `deriveZIndexMetrics` deriving `siblingIndex`, hierarchy `depth`, and `frontToBack` pre-order traversal sequence without mutating document state.
- **Intersection over Area (IoA)**: Pure `computeBoxIoa` utility for spatial overlap thresholding.

### Fixed

- **Export Configuration Packaging**: Pointed root `package.json` entry points (`main`, `module`, `types`) directly to built `./dist/*` artifacts and aligned `publishConfig` to prevent runtime module resolution divergence in strict Node ESM and bundler environments.
- **Event Listener Teardown via AbortController**: Consolidated all editor listeners (`wheel`, `pointer*`, `keydown`, `keyup`, `blur`, `visibilitychange`) to accept an atomic `AbortSignal`, ensuring zero listener leaks on `editor.destroy()`.
- **Incremental Spatial Index Updates**: Added `findIncrementalSpatialChanges`, `updateSpatialIndexItem`, and `updateSpatialIndexFromDocument` to update leaf nodes and recompute ancestor bounding boxes in $O(\log N)$ time, avoiding full $O(N \log N)$ STR tree rebuilds during interactive drag and resize operations.

## [0.9.3] - 2026-11-15

### Added

- **Shape Fill Styles**: Added `FILL_STYLES` closed registry (`none`, `subtle`, `solid`, `hatch`) to contracts. Shapes support `fillStyle` with transparent (`none`) backgrounds, semi-transparent tints (`subtle`), solid colors (`solid`), and SVG `<pattern>` cross-hatching (`hatch`).
- **Style Command Integration**: Extended `SetShapeStyle` command and `applySetShapeStyle` with full inverse undo/redo support for `fillStyle`.
- **Renderer Fill Resolution**: Pure `resolveShapeFill()` helper supporting instance-scoped SVG pattern defs and deterministic fills.
- **Editor Style API**: Updated `editor.setShapeStyle()` interface to accept `fillStyle?: FillStyle | null`.
- **Spatial Index Lifecycle & Canonical Equivalence**: Added `invalidateSpatialIndex()` on `CanvasController` and canonical fallback for spatial equivalence checking when map key order varies without geometric drift.
- **Transaction-Driven Incremental SVG Patching**: Incremental DOM `outerHTML` patching for in-place property mutations across multi-selections of any size, eliminating full SVG scene re-serialization.
- **Re-entrant Batch Scopes**: Stack-tracked `batchDepth` in `CanvasController.batch()` to isolate nested batch execution and prevent premature event flushing.
- **Container Resize Handling**: Integrated `ResizeObserver` on editor container with zero-dimension hidden state skipping and automatic viewport recalibration.
- **Custom Shape Extensions**: Extension API with runtime registration, validation, default shape factory, and hit-testing hooks.
- **Document JSON Paste Support**: Native clipboard ingestion of full document JSON trees (`schema.version: 1`) with shape limit enforcement and ID remapping.
- **Multi-Editor Browser Isolation**: Independent gesture controllers, history stacks, and camera state verified in Chromium.
- **Macro Performance Benchmarks**: Viewport culling and hit-test benchmarks scaling to 20,000 shapes (2x safety margin).

### Fixed

- **Spatial Index Cache Thrashing**: Spatial index cache keyed on spatial equivalence rather than document object identity, preventing index rebuilds on every non-spatial property edit.
- **Multi-Touch Scene Reset Leaks**: Pruned stale touchTracker points and forced scene transform reset on multi-touch pinch cancellation.
- **Ghost Shape Selection**: Pruned non-existent shape IDs in `editor.select` and `editor.selectMany`, exposing `reconcileSelection()`.
- **Custom Shape Mount Rendering Overhead**: Skipped document re-hydration and forced render in `registerCustomShape` when zero instances of the shape kind exist.
- **Select Tool Marquee Overlay**: Marquee selection rectangle rendered with `fill="none"` borders only to eliminate solid background color occlusion.
- **Pointer & Clipboard Isolation**: Resolved clipboard envelope shadowing, pointer capture release leaks, and paste shape boundaries across concurrent editors.

## [0.9.0] - 2026-11-10

### Added

- **In-Tree Spatial Index**: Sort-Tile-Recursive (STR) packed 2D R-Tree providing $O(\log N + K)$ point hit-testing, box-picking, and viewport culling with zero runtime dependencies.
- **Magnetic Alignment Snapping**: Pure snap solver for edge-to-edge, center-to-center, and handle-constrained resize snapping with live counter-scaled SVG guide lines.
- **Multi-Touch Gestures**: Two-finger pinch-to-zoom and pan via pure `TouchTracker`, with pointer capture lifecycle management and `pointerType === "touch"` filtering.
- **Transform-Only Camera Optimization**: Hardware-accelerated viewport transforms decoupled from document scene re-serialization, eliminating frame drops during pan and zoom.
- **Platform-Aware Reparenting**: Enforced neutral canvas non-reparenting for geometric rectangles while enabling structural parenting inside container shapes.
- **Clipboard & Security Hardening**: Validated shape boundary schemas and prototype pollution guards on OS clipboard paste.

## [0.8.0] - 2026-11-09

### Added

- **Interactive Editor (`createEditor`)**: DOM-mountable SVG canvas editor with zero runtime dependencies.
- **In-Memory & System Clipboard**: Copy (`Mod+C`) and paste (`Mod+V`) shortcuts with subtree cloning, offset cascading, automatic child-parent ID remapping, and `navigator.clipboard` synchronization.
- **Text Content API**: `setTextContent(id, text)` programmatic method on `Editor` executing `COMMANDS.setShapeContent`.
- **Proportional Multi-Resize**: Multi-selection handles anchored to collective selection bounds (`unionBoxes()`), resizing child shapes proportionately.
- **Instance-Scoped ID Generator**: `createShapeIdGenerator()` replacing module-scoped sequence counters to prevent cross-editor leakage.
- **Style and Ordering APIs**: `setShapeStyle()` on `Editor` supporting fill, stroke, strokeWidth, and fillStyle.
- **Controller Event Dispatch**: `machineChanged` event added to `CONTROLLER_EVENTS`, emitted on finite state transitions.
- **Document History Preservation**: `{ preserveHistory?: boolean }` option added to `setDocument()` and `loadJson()`.
- **Gesture Drag Threshold & Additive Marquee**: 3px drag movement threshold suppressing unintentional drags, and Shift+marquee additive multi-selection.
- **Tiered Geometry Export**: `unionBoxes()` exported from SDK entry point alongside core bounding box helpers.

### Removed

- **Module-Level `nextShapeId` and `seedShapeSequence`**: Removed in favor of instance-scoped `createShapeIdGenerator(doc)` to eliminate global ID collision hazards across instances.
