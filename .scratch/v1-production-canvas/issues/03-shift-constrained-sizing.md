# 03: Shift-Constrained Aspect Ratio, Square/Circle & 45° Line Sizing

**What to build:** Add modifier-key geometric constraints (`Shift` by default, with an option to override the modifier key) during draw and resize gestures. Holding the constraint modifier produces perfect squares/circles when drawing boxes/ellipses, preserves original aspect ratio when resizing shapes, and constrains drawn lines to 45-degree angle increments.

**Blocked by:** 01: Fix Pointer Snapping Bugs (Flipped Resize, Draw-Start, Alt Release)

**Status:** done

- [x] Holding `Shift` while drawing a rectangle, ellipse, or custom shape constrains width and height to equal dimensions (1:1).
- [x] Holding `Shift` while resizing a single shape or multi-selection preserves the original aspect ratio from the anchored corner/edge.
- [x] Holding `Shift` while drawing a line constrains the endpoint to the nearest 45-degree angle increment from the start point.
- [x] Constraints compose cleanly with active grid/shape snapping and support configuring the modifier key in editor options.
- [x] All tests pass and `pnpm check` is green.
