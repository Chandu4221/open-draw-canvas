# 06: Line Arrowheads & Endpoint Snapping

**What to build:** Add configurable start and end arrowhead markers (`startArrow`, `endArrow`) to line shapes with deterministic SVG `<marker>` rendering, and upgrade snapping so line shapes snap and expose targets at their actual start/end endpoints rather than only their axis-aligned bounding box.

**Blocked by:** 01: Fix Pointer Snapping Bugs (Flipped Resize, Draw-Start, Alt Release)

**Status:** done

- [x] Line shapes support optional `startArrow` and `endArrow` marker styles, validated at the document boundary and preserved through JSON serialization.
- [x] SVG export renders scoped `<marker>` definitions (isolated per editor instance) and attaches `marker-start` / `marker-end` cleanly.
- [x] Drawing or moving lines snaps to actual line endpoints in addition to standard box targets.
- [x] All tests pass and `pnpm check` is green.
