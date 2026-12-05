# 07: Built-In Inline Text Editing Overlay

**What to build:** Add a built-in inline DOM text-editing overlay so double-clicking a text shape (or pressing `Enter` when a text shape is selected) opens an auto-focused, zoom-aligned `<textarea>` directly over the shape, committing changes via an undoable transaction on blur or `Ctrl/Cmd+Enter` and canceling on `Escape`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Double-clicking a text shape (or pressing `Enter` on a single selected text shape) mounts an inline `<textarea>` aligned to the shape's screen-space bounds and zoom.
- [ ] Pressing `Ctrl/Cmd+Enter` or blurring the input commits the updated text via an undoable `setTextContent` transaction; pressing `Escape` cancels without mutating the document.
- [ ] While the inline editor is active, canvas keyboard shortcuts (like `Delete`, `V`, `R`) do not intercept typing inside the `<textarea>`.
- [ ] Destroying the editor cleans up any open inline text overlay without leaks.
- [ ] All tests pass and `pnpm check` is green.
