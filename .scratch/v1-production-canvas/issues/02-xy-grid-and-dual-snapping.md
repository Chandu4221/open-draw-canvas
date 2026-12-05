# 02: XY Graph-Paper Grid & Dual Grid/Shape Snapping

**What to build:** Add an optional world-space graph-paper grid background behind shapes and a snap-to-grid solver that works alongside magnetic shape-to-shape alignment. Users can configure grid spacing, subdivisions, visibility, independent toggles for shape vs. grid snapping, and priority (`shapes-first` default or `grid-first`).

**Blocked by:** 01: Fix Pointer Snapping Bugs (Flipped Resize, Draw-Start, Alt Release)

**Status:** ready-for-agent

- [ ] Enabling grid display renders a zoom-aware world-space graph-paper grid behind document shapes that pans and zooms in lockstep with world coordinates.
- [ ] Moving, drawing, and resizing shapes snap to configured grid increments when grid snapping is enabled.
- [ ] When both shape alignment and grid snapping are enabled, `shapes-first` (default) prefers shape-to-shape guides within threshold and falls back to the grid; `grid-first` reverses the priority.
- [ ] `SnapConfig` supports independent `shapes` and `grid` toggles without breaking existing boolean `snapping` usage.
- [ ] All tests pass and `pnpm check` is green.
