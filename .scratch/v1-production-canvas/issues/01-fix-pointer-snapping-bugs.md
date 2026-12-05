# 01: Fix Pointer Snapping Bugs (Flipped Resize, Draw-Start, Alt Release)

**What to build:** Make pointer snapping reliable across all move, resize, and draw gestures. When resizing a shape past its opposite edge (flipping), snapping must track the actively dragged edge rather than the anchored edge. When starting to draw a new shape or line, the initial corner must snap on pointer down. When holding or releasing `Alt` at pointer release, snapping must re-evaluate the live modifier state before committing.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Resizing any corner or edge handle past the opposite edge (flipping the bounding box) snaps the dragged edge to nearby targets and renders alignment guides on the dragged edge.
- [x] Starting a draw gesture (`rect`, `ellipse`, `line`, `text`) snaps the initial anchor point on pointer down when within snap threshold of a target.
- [x] Holding `Alt` disables snapping on commit even if `Alt` is pressed right at pointer up without an intervening pointer move.
- [x] All existing and new editor/snap tests pass and `pnpm check` is green.
