# 09: Opt-In Configurable Toolbar & Headless Descriptor API

**What to build:** Add an opt-in configurable toolbar (`toolbar: false` by default; `toolbar: true | ToolbarConfig`) backed by a headless `editor.getToolbarItems()` descriptor API, allowing host projects to either mount a lightweight, CSS-variable-themed built-in toolbar (including plugin-contributed items) or render their own UI from the live descriptor.

**Blocked by:** 08: Unified `CanvasPlugin` System & Open Tool Registry

**Status:** ready-for-agent

- [ ] With `toolbar` omitted or `false`, no toolbar DOM elements are mounted into the container.
- [ ] With `toolbar: true` or a `ToolbarConfig` (position, included/excluded items, theme hooks), the editor mounts an accessible toolbar overlay synced with active tool, selection, and undo/redo state.
- [ ] `editor.getToolbarItems()` returns the resolved list of built-in and plugin-contributed toolbar items, updating when plugins are registered or tool/history state changes.
- [ ] Clicking toolbar items switches tools or invokes actions/plugin callbacks, and `editor.destroy()` removes the mounted toolbar DOM.
- [ ] All tests pass and `pnpm check` is green.
