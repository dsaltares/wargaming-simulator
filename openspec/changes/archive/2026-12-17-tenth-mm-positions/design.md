# Design

## Context

Builds on `docs/architecture.md`, mainly **Determinism**, **Units** and **Geometry**. What
this change touches:

- `model/geometry.ts`: `Mm` is `z.number().int()`. `PointSchema` (`{ x: Mm, y: Mm }`) is used
  only for positions: a stand's `position`, `stand.move`'s `to`, the `by` of `stands.move` and
  `units.move`, and `unit.add`'s stand positions. `SizeSchema` and the base schemas use `Mm`
  directly.
- `model/clamp.ts`: `roundMm` is `Math.round` with −0 turned into 0. It rounds both lengths
  (on-table limits) and positions: slot centres (`closeOrderLayout`, `relayFromSlot0`),
  `turnPoint`, `staggeredLayout`, `clampStandPosition`, and in `placement.ts` the contact steps
  of `moveGroup` and `straightOffset`'s result.
- The app rounds pointer offsets (`logic/drag.ts`) and the new unit's slot 0
  (`logic/unit-form.ts`) with `roundMm`.
- Overlap already allows 0.1 mm (`state.overlap`). Footprints are shrunk by 0.05 mm, and stands
  of one close-order unit are never judged against each other.

## Goals / Non-Goals

**Goals:**
- A computed position lands within 0.05 mm per axis of its exact value, so mixed-base
  regiments with odd slot sizes line up (`state.slot-centre#flush`).
- Every browser still computes the same state from the same commands.
- Saved games and autosaves from before this change load unchanged.

**Non-Goals:**
- A new unit of length, or a conversion layer between core and the renderer.

## Decisions

### 1. Positions are decimals in mm on a 0.1 mm grid (`state.integers`)

`model/geometry.ts` gets a position number schema next to `Mm`: a finite number v with
`Math.round(v × 10) / 10 === v`. `PointSchema` uses it. `Mm` stays as it is for sizes.
Validation keeps its error codes: `invalid-position` from commands and `invalid-shape` from
decoding.

`model/clamp.ts` gets `roundPosition(v)`: `Math.round(v × 10) / 10`, with −0 turned into 0.
Every call above that rounds a position switches to it. `roundMm` stays for lengths: on-table
limits (`state.on-table`) and the staggered row pitch (`state.stagger`). `drag.ts` keeps
`roundMm` for pointer offsets. In `unit-form.ts` the focus is rounded with `roundMm` and the
slot 0 it gives with `roundPosition` (`unit.add-place`).

Determinism: + − × ÷ on IEEE doubles are exact in every engine, the trig table is shared, and
`Math.round` is exact. So `Math.round(v × 10) / 10` gives the same double everywhere. That
double is the one JSON parsing gives for the same decimal text (`0.3` encodes as `"0.3"` and
decodes to the same number), so encoding still round-trips (`state.serializable`). A stored
number that was not rounded, such as `0.1 + 0.2`, fails the schema check instead of drifting
quietly.

Alternatives considered:
- **Integer tenths of a mm** (`5125` for 512.5 mm). This is exact in binary. But every length
  in the specs, the codec and the dialogs would change scale, or sizes and positions would use
  different units. Both are a large rewrite for no gain in determinism.
- **A ⅛ mm grid**: exact in binary, but the values (17.625) are unfamiliar to people reading
  saves and scenarios.
- **A 0.5 mm grid**: exact and simple. It fixes square facings, but at angled facings stands
  can still be 0.5 mm out of line.
- **Rounding only in the renderer**: the state and the drawing would disagree, and decoding
  checks `formation-mismatch` against the stored positions.

### 2. The contact search steps offsets on the same grid (`state.contact`)

`moveGroup` keeps n = ⌈|delta|⌉ steps and rounds each step's offset with `roundPosition`. A
start such as 512.5 plus a whole-mm offset stays on the grid. A diagonal move may now stop a
fraction of a millimetre nearer its target than before. Non-scenario tests that pin those
values, such as "steps a diagonal move back along its line", are updated.

### 3. Nothing else changes scale

The renderer maps 1 mm to 1 Three unit and already takes floats. The measure tool, the move
label and distances already use floats. The codec's canonical form is unchanged: numbers in
their shortest round-trip form.

## Risks / Trade-offs

- [A code path stores a position without `roundPosition`] → The schema rejects it when the
  state is decoded, and `unit.add` and the move commands reject it as `invalid-position`. Unit
  tests cover each rounding site through its scenario.
- [A gap or crossing of exactly 0.1 mm between stands of different units at angled facings] →
  This is within the overlap tolerance already (`state.overlap`), and every browser decides it
  the same way.
- [Old clients can't read a game saved with decimal positions] → There is one deployed version
  and no online play yet. `file.format`'s version stays 1, because whole-mm files are still
  valid.
- [The scenario `state.slot-centre#rounded` keeps its title "Slots are rounded to whole mm"]
  → The strict spec gate won't accept a renamed scenario in a MODIFIED requirement. Its steps
  say 0.1 mm, and the steps are what the tests check.

## Migration Plan

None. Every existing whole-mm state, command and saved file is still valid.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add a unit of 2 "Square 25 mm" stands and a unit of 1 "Rect 25 × 50 mm" stand. Select both
units, group them in close order with 2 files with the square stands first, and zoom in. The
25 × 50 mm stand takes the left file's second and third ranks, centred 37.5 mm behind the
first stand, with its front flush against that stand's back and no gap.

## Architecture updates

On archive, **Determinism** reads "Integers only, except positions, which are multiples of
0.1 mm (`roundPosition`)", and **Units** says close-order centres are rounded with
`roundPosition`. The note under **Geometry** that slot rounding lets close-order stands cross
"by under 1 mm" becomes "under 0.1 mm".
