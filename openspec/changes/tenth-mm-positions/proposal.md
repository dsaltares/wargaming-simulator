# Proposal

## Why

Positions are whole millimetres, so any centre that falls on a half millimetre is rounded. In a
regiment with 25 mm slots, a 50 × 25 mm or 25 × 50 mm stand's centre is 12.5 mm from its slots'
centres. It is drawn 0.5 mm out of line with the stands around it, and up to about 1 mm out at
angled facings. That step is visible when the table is zoomed in. Uniform regiments at angled
facings and staggered skirmish rows have the same rounding, only smaller.

## What Changes

- **Positions are kept to 0.1 mm.** A stand's `position`, `stand.move`'s `to` and the `by` of
  `stands.move` and `units.move` are multiples of 0.1 mm, stored as decimals in mm
  (`{"x":12.5,"y":-0.1}`). Every computed position (slot centres, turned points, staggered
  layouts, re-laid regiments, clamped targets, contact steps) is rounded to 0.1 mm instead of
  1 mm.
- Every other number keeps its rule. Lengths (table, bases, chain and spread, on-table limits,
  staggered row pitch) stay whole millimetres, and angles stay whole tenths of a degree.
- Pointer input stays whole millimetres: drag offsets and the camera focus a new unit is
  centred on.
- **BREAKING** (state and commands): positions such as 300.4 that used to fail with
  `invalid-position` or `invalid-shape` are now valid. Only values finer than 0.1 mm are
  refused. Saved games with whole-millimetre positions still load unchanged.
- Scenarios whose numbers came from whole-millimetre rounding change their expected values.

## Out of scope

- Finer lengths for bases, tables or coherency distances, and finer angles.
- Showing positions to the player. The move label and measuring still show inches or cm to one
  decimal.
- Changing the 5 mm placement search grid or the 0.1 mm overlap tolerance.
- Changing how pointer drags are rounded (`drag.move`, `drag.straight`).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: the number rule (`state.integers`, renamed), the state shape, position errors,
  contact steps, group and unit moves, and the rounding of slot centres, turned points,
  staggered layouts and re-laid regiments. New scenarios `state.integers#tenths` and
  `state.slot-centre#flush`.
- `unit-tools`: where a new unit goes (`unit.add-place`) and the staggered skirmish layout's
  expected positions (`unit.skirmish-layout`).

## Impact

- `packages/core`: `model/geometry.ts` (a position schema on the 0.1 mm grid next to `Mm`),
  `model/clamp.ts` (a position rounding function next to `roundMm`), and the rounding calls in
  `model/formation.ts`, `model/placement.ts` and `model/stagger.ts`. Tests that use 300.4, 12.5
  or 10.5 as invalid values change.
- `packages/app`: `logic/unit-form.ts` (the new unit's slot 0). The renderer already works in
  mm floats.
- `docs/architecture.md` (Determinism, Units): see `design.md`.
