# Design

## Context

See proposal.md for the why. This builds on `docs/architecture.md`:

- Units turn only about their centre: `unit.rotate` (absolute facing) through
  `rotateUnit` in `core/model/placement.ts`, which walks back 0.1° at a time with
  `closestFreeTurn`. A close-order unit turns slot 0 with `turnPoint` and is re-laid with
  `closeOrderLayout`, while a skirmish unit turns every centre.
- The rotate handle is a `TurnSubject` driven by `renderer/rotate-controller.ts`, posed by
  `handlePose` in `logic/rotate.ts`, and hit-tested by `drag-input-edge.ts` before stands.
  Terrain reuses the same controller with its own subject (`piece-turns.ts`), and it keeps
  its handle in front.
- Move feedback (MOV) already draws ghosts (`stand-ghost:<id>`), a `move-line` and the
  `move-label` from `drag-store.ts`, formatted by `measure.format`.

## Goals / Non-Goals

**Goals:** one history step per wheel; the preview equals the command (as for drags and turns);
the wheel walk and its contact rules shared with `unit.rotate`; no change to saved games.

**Non-Goals:** keyboard wheeling, wheeling a stand selection, enforcing move allowances, and
moving terrain's rotate handle.

## Decisions

### 1. One command, `units.wheel { unitIds, pivot, turn }` (`state.wheel-units`)

`commands/units-wheel.ts` exports `UnitsWheelSchema`: `unitIds` (EntityId array),
`pivot: z.enum(["left", "right"])`, and `turn` as an integer from −1800 to 1800 in tenths,
positive clockwise. `apply` checks `unit-not-found`, `invalid-unit-list` and `invalid-turn` the
same way `units.move` and `unit.rotate` do, then `facings-differ` (`state.wheel-errors`). It is
dispatched from `apply-command.ts` and added to the command union (`state.unit-commands`).

- The turn is relative, because a group has one wheel but every unit keeps its own stands'
  facings. A skirmish unit's stands may face different ways.
- The pivot is named by side, not given as a point. The command then carries intent only (the
  architecture's rule), and the corner is recomputed from the state, so a replayed or remote
  command can't disagree with it.
- Rejected: `unit.rotate` followed by `units.move`. That is two history steps, its contact
  rules differ from a turn's, and the preview would not equal the result. Also rejected: an
  optional pivot point on `unit.rotate`, since an absolute facing can't express a group and the
  point would be a decimal argument. Also rejected: one command per unit, which is several
  history steps and lets units in a line block each other part-way.

### 2. The wheel frame from footprints (`state.wheel-frame`)

`model/wheel.ts` holds `wheelFrame(units, stands)`. It computes `{ frontLeft, frontRight,
rearLeft, rearRight, width }` from the extremes of every footprint (`support(footprint(s))`)
along R and F at the common facing, without rounding. It uses footprints, not slots, so the
same code covers skirmish units, mixed bases and a short rear rank, and the handles sit exactly
where the bases are seen. `handlePose` already measures the front this way.

### 3. The group turn shares the unit walk

`placement.ts` gains `wheelUnits(state, unitIds, pivot, turn)`. It is `rotateUnit` generalised:
the centre is the pivot corner, the members are every listed unit's stands (which never block
each other, as in `moveGroup`), and each unit's stands go through the existing `turnedStands`
step (close order: slot 0 then `closeOrderLayout`; skirmish: each centre). `closestFreeTurn`
walks from 0 to `turn`. `rotateUnit` is then a one-unit call with its centre, so the two can't
drift apart. Positions are rounded only by `turnPoint` and the layout, as today. If
tenth-mm-positions merges first, they follow its 0.1 mm grid with no change here.

### 4. App: a wheel subject and its reducer (`wheel.drag`, `wheel.release`)

- `logic/wheel.ts` (pure): `wheelTarget(selection, game)` returns the selected unit IDs when
  only units are selected and they all have the same `unitFacing`, else none.
  `wheelHandlePoses` gives the two handle centres: each rear corner + 15 mm·(−F) + 15 mm
  outward along ∓R. `reduceWheel` is the `WheelState` machine: `idle`, or `wheeling { unitIds,
  pivot, pivotPoint, press, turn, stands }`. The turn is
  `signedAngle(press − pivot, point − pivot)`, rounded to tenths or snapped to 150 with Shift.
  The drawn `stands` come from core's `wheelUnits`, and the drawn turn is read back from the
  first stand's facing change, so the label measures what the command will do.
- The subject is fed by `rotate-controller.ts`. It already owns press, Shift, frame, release
  and cancel, so the wheel is a second `TurnSubject` with `handle()` widened to a list of
  poses, and the press records which handle was hit. Rejected: a separate wheel controller,
  because it would duplicate the Shift, Escape and busy plumbing that the turn already has.
- `drag-input-edge.ts` hit-tests wheel handles with the rotate handle, before stands, at
  `HANDLE_HIT_RADIUS`. A wheel in progress counts as `busy()`, like a turn.

### 5. Feedback (`wheel.feedback`)

`drag-store.ts` gains a wheel entry `{ ghosts, pivot, from, to, radius, distanceMm }`.
`move-feedback-mesh.tsx` draws the ghosts, and draws the arc as a `wheel-arc` line of segments
of at most 1° at table height. `move-label.tsx` renders the label with
`data-testid="wheel-label"`, anchored at `to`. The distance is `width × |turn| × π / 1800`.
Reusing the move feedback keeps one look for "how far did this go".

### 6. The rotate handle behind (`rotate.handle`, `rotate.drag`)

`handlePose` uses −F and the rear extent. The drag faces `bearing(point, centre)`, from the
pointer to the centre, instead of `bearing(centre, point)`. Terrain's subject keeps its own
`handle()` and bearing, so terrain doesn't change.

### 7. Names for tests

The new objects are `wheel-handle:left` and `wheel-handle:right` (named by the rear corner
they sit behind) and `wheel-arc`, plus `data-testid="wheel-label"`.

## Risks / Trade-offs

- [Rounding at the table edge makes the stopping step inexact] → `state.wheel-units#edge` and
  `wheel.feedback#edge` assert a range, as `state.rotate-unit#contact` does.
- [Handles crowd a small stand: two wheel handles and the rotate handle in one row] → the wheel
  handles sit 15 mm out as well as back, so a 25 mm stand's handles are 27.5 mm apart, well
  clear of the 6 mm hit radius.
- [Players used to the front handle] → the drag still keeps the handle under the pointer. Only
  where it starts changes.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add a close-order unit of 10 "Square 25 mm" stands in 5 files and select it. Drag the handle
behind its rear-left corner forward: the unit wheels about its front-right corner, ghosts mark
where it started, and the label reads the distance the front-left corner travelled (`7.7"` at
90°). Add a second unit facing the same way, Shift-click it, and wheel both as a line.
