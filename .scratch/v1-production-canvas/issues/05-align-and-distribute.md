# 05: Align & Distribute Layout Commands

**What to build:** Add programmatic alignment (`left`, `center`, `right`, `top`, `middle`, `bottom`) and even distribution (`horizontal`, `vertical`) operations to the editor so multi-shape selections can be tidied in a single atomic, undoable transaction.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `alignShapes(alignment, ids?)` aligns 2+ targeted (or selected) shapes to their collective boundary/center along the chosen edge or axis.
- [ ] `distributeShapes(axis, ids?)` spaces 3+ targeted (or selected) shapes evenly between the outermost shapes along the horizontal or vertical axis.
- [ ] Both operations execute as a single atomic transaction so a single `undo()` reverts all moved shapes together, and respect parent-relative coordinates for nested shapes.
- [ ] All tests pass and `pnpm check` is green.
