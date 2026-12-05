# 08: Unified `CanvasPlugin` System & Open Tool Registry

**What to build:** Introduce a unified `CanvasPlugin` contract (`plugins` option and `editor.use(plugin)`) and open namespaced custom `ToolId`s (`"<scope>:<name>"`) so host projects can bundle custom shapes, custom interactive pointer tools, keyboard shortcuts, SVG overlays, and toolbar item descriptors with clean setup/teardown lifecycles.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `ToolId` accepts validated namespaced custom tool IDs (`"<scope>:<name>"`) alongside closed built-in `TOOLS` constants.
- [ ] `CanvasPlugin` supports `id`, optional `setup(editor)` (returning optional teardown), `shapes`, `tools` (with pointer lifecycle handlers), `shortcuts`, `overlays`, and `toolbarItems`.
- [ ] Existing `customShapes` and `renderCustomOverlays` options continue to work without breaking changes.
- [ ] Calling `editor.destroy()` invokes all plugin teardown hooks cleanly.
- [ ] All tests pass and `pnpm check` is green.
