# 04: First-Class Shape Rotation (Handle, Hit-Test, Spatial AABB & SVG)

**What to build:** Add first-class `rotation` (degrees around box center) to shapes with a `rotatable` capability, interactive rotation handle on selection overlays (with `Shift` 15-degree snapping), local-space hit-testing on rotated geometry, rotated-corner AABB bounds in the R-Tree spatial index, SVG `rotate(...)` rendering, and lossless undo/redo command support.

**Blocked by:** 03: Shift-Constrained Aspect Ratio, Square/Circle & 45° Line Sizing

**Status:** ready-for-agent

- [ ] Shapes accept an optional finite `rotation` in degrees (default `0`), validated at document boundaries and serialized cleanly in JSON.
- [ ] Selecting a rotatable shape displays a rotation handle; dragging it rotates the shape around its box center, with `Shift` snapping to 15-degree increments.
- [ ] Document rotation mutations execute through invertible commands so undo/redo restores exact prior angles.
- [ ] Broad-phase R-Tree queries use the rotated-corner AABB and narrow-phase hit-testing evaluates points in the shape's unrotated local space.
- [ ] SVG export renders rotated shapes accurately with `rotate(angle cx cy)` transforms.
- [ ] All tests pass and `pnpm check` is green.
