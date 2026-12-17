# Design

## Context

Feedback on wheeling (`archive/2026-12-17-wheeling`, WHL). It builds on `docs/architecture.md`
(App: the rotate and wheel handles, WHL §4) and on tenth-mm-positions (#286), which rounds
`turnPoint` and `closeOrderLayout` to 0.1 mm. What this change touches:

- `logic/wheel.ts`: `wheelHandlePoses` puts each ball at the rear corner + 15 mm·(−F) +
  15 mm·(∓R), with the pose's `facing` set to the units' facing. `moveWheel` snaps Shift turns
  to 150 tenths.
- `renderer/rotate-handle.tsx`: the ball is at the group's origin and the stem runs from it
  along local +z, which is against the pose's facing. So with a unit's facing, every unit,
  stand and wheel handle's stem points away from the unit. Terrain poses its handle in front
  with the piece's facing, so its stem already points at the piece.
- Core: `rotateUnit` and `wheelUnits` share `turnUnits` → `turnedStands`. A close-order unit
  turns its first stand with `turnPoint` and lays the rest out from it with
  `closeOrderLayout`. A skirmish unit turns each centre.

## Goals / Non-Goals

**Goals:** handles that read as part of the corner or edge they turn; regiments that stay in
line through any number of turns; a Shift wheel that lands on whole inches or centimetres; no
change to commands or saved games.

**Non-Goals:** finer positions or facings, a distance-based wheel command, changes to the
rotate handle's ball position or hit radius.

## Decisions

### 1. A handle pose's facing is the bearing from what it turns to the ball (`rotate.stick`)

`HandlePose.facing` changes meaning: it becomes the bearing from what the handle turns to its
ball, so the stem along local +z points back at what it turns. `RotateHandle` stays as it is.

- `handlePose` (unit or stand rotate handle, behind) returns facing + 1800, mod 3600.
- `wheelHandlePoses` returns facing + 2250 for the left handle and facing + 1350 for the
  right one, mod 3600: back and out at 45°.
- Terrain's `piece-turns.ts` keeps the piece's facing, which is already the bearing to its
  ball.

The stem stays `HANDLE_REACH` (15 mm) long, so it starts exactly at the footprint's farthest
point or at the corner.

Alternatives considered:
- **Flip the stem in `RotateHandle` to −z.** This fixes units but breaks terrain's handle,
  which would then need its own flag.
- **A `stem` direction field on `HandlePose`.** This is more explicit but repeats the facing.
  One field is enough once its meaning is "where the handle points".

### 2. Wheel balls 15 mm out from the corner at 45° (`wheel.handles`)

`wheelHandlePoses` puts each ball at `corner + HANDLE_REACH · (−F ∓ R) / √2`, unrounded. For a
25 mm stand that is (±23.1, −23.1). The rotate ball (0, −27.5) is then 23.5 mm from each wheel
ball, well clear of `HANDLE_HIT_RADIUS` (6 mm). The press point is still the pointer's table
point, so `reduceWheel` needs no change for this.

Alternative considered: **the ball on the corner itself.** The hit area would then cover the
stand's corner and steal presses meant for dragging the unit.

### 3. Alignment is proved, not added (`state.turn-aligned`)

Nothing in core changes. Once #286 has merged:

- `turnPoint` rounds the first stand to 0.1 mm, so it is within 0.05 mm per axis of exact.
- `closeOrderLayout` lays every other stand out from that rounded first stand and rounds each
  to 0.1 mm, so each is within 0.05 mm of its exact slot.

Neighbours are therefore in line to within 0.1 mm per axis, and a later turn re-lays from the
first stand, so errors don't build up. The tests sweep every turn through both `unitsWheel`
and `unitRotate` (`apply` on an empty table, ~7,200 calls of 10 stands, well under a second)
and wheel 36 times in a row. On main without #286 the sweep fails with 1.2 mm, which is the
reported bug.

Alternatives considered:
- **Unrounded positions.** These break `state.integers`, and with it determinism and the
  codec.
- **Snapping the whole block to one rounded offset.** This doesn't help. Slot offsets at an
  angle aren't multiples of 0.1 mm, so some rounding is unavoidable. Rounding each slot
  independently from one anchor is the best a 0.1 mm grid allows.

### 4. Shift snaps the arc, the turn follows (`wheel.snap`)

The move event gains the chosen units: `{ type: "move", point, shift, units }`. `wheelTurns`
gets the `UnitsStore` and reads `getUnits()` on every move, so a units change mid-wheel takes
effect at the next move. With Shift held, `moveWheel` computes:

```
arc  = frame.width × |degrees| × π / 180
n    = Math.round(arc / MM_PER_UNIT[units])          // 25.4 or 10
turn = sign(degrees) × min(1800, Math.round(n × MM_PER_UNIT[units] / frame.width × 1800 / π))
```

`logic/units.ts` exports `unitMm(units)` for `MM_PER_UNIT`. The rest stays as it is: the
contact walk, the turn read back from the first stand, and `turn === 0` applying nothing.
`SHIFT_STEP` leaves `wheel.ts`, and the rotate handle keeps its own 15° snap.

- The facing grid (0.1°) limits exactness. The arc is within 0.05° × width of the whole unit,
  and the label (tenths of a unit) reads exactly `n.0`.
- Rejected: **a distance-based `units.wheel` argument.** The turn would still be rounded to
  0.1° when stored, so nothing is gained, and the command shape would change.
- Rejected: **floor instead of nearest.** It never overshoots a move allowance, but nothing is
  enforced and nearest matches the ruler's rounding.

### 5. `wheel.drag` becomes `wheel.swing`

The strict spec gate keeps scenario titles in a MODIFIED requirement, and
`wheel.drag#precision` names 15° steps. The requirement is removed, and `wheel.swing` takes
its text with new IDs. Tests `[wheel.drag#right|left|group]` are renamed to `wheel.swing`, and
`#precision` is split into `wheel.swing#tenths` and `wheel.snap#inches`.

## Risks / Trade-offs

- [#286 not merged when this is built] → The sweep scenario fails. This change PR stays a draft
  until #286 merges, and the breakdown may start only after that.
- [Browser tests press the ball at its rounded spot (−23.1, −23.1) instead of
  (−23.107, −23.107)] → Every drag target was checked with both points. The turns round to the
  same tenth.
- [The stem now crosses the 15 mm gap between the unit and the ball, which is where players
  used to click empty table] → Only the 6 mm around the ball is a hit target. The stem isn't.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add a close-order unit of 10 "Square 25 mm" stands in 5 files and select it. Each wheel
handle's stick runs out from a rear corner at 45°, and the rotate handle's stick runs back from
the rear edge, with the balls at the far ends. Drag the rear-left ball a little past 30° and
zoom in: every stand stays flush with its neighbours. Hold Shift while wheeling: the label
steps through `1.0"`, `2.0"`, `3.0"`… (or whole cm with Centimetres chosen).

## Architecture updates

On archive, under App, the wheel-handle note reads "`wheelHandlePoses` puts one 15 mm out from
each rear corner at 45°" and "(Shift snaps the wheeled arc to whole inches or cm)". The rotate
handle note adds "A `HandlePose`'s facing is the bearing from what it turns to the ball, so
the stem points back at it."
