# Design

## Context

See proposal.md for the why. This builds on `docs/architecture.md`:

- `placement.ts`'s `turnUnits` (private) turns listed units about a point with the shared
  contact walk (`closestFreeTurn`). `rotateUnit` calls it with the unit's centre, and
  `wheelUnits` with a front corner of `wheelFrame`.
- A Shift drag passes the target through `straightOffset(state, ids, by, facing)`, with
  `axis` fixed at the press in `logic/drag.ts`. `snapOf` passes `{ axis }` to `findSnap`, so
  `snap.straight` only closes gaps along that facing.
- The rotate handle's target is `TurnTarget` (`logic/selection.ts`): one unit, one stand, or
  none. `logic/rotate.ts` poses the handle with `handlePose`, and `reduceRotate` turns the
  target with `rotateUnit` or `rotateStand` and releases `unit.rotate` or `stand.rotate`.
  Q and E go through `turnForKey` in `logic/turn-keys.ts`.
- `logic/wheel.ts`'s `wheelTarget` already finds "several selected units that share a facing".

## Goals / Non-Goals

**Goals:** a block turn is one history step, and its preview equals its command. The block turn
shares the wheel's walk and contact rules. Shift-sideways reuses `straightOffset` and the
straight snap unchanged. Saved games don't change.

**Non-Goals:** turn feedback (ghosts, labels), a rotate handle for mixed facings, and changes
to the wheel handles' behaviour.

## Decisions

### 1. A new command, `units.turn { unitIds, turn }` (`state.turn-units`)

`commands/units-turn.ts` exports `UnitsTurnSchema`: `unitIds` (EntityId array) and `turn`
(`TurnSchema`, −1800 to 1800 tenths, positive clockwise). `apply` checks
`state.turn-units-errors` in the same order as `units.wheel`. Move those four checks from
`units-wheel.ts` into a shared `unitGroupError(state, unitIds, turn)` in `unit-checks.ts`, and
call it from both commands. Then add the command to the union and to `apply-command.ts`
(`state.unit-commands`).

`placement.ts` gains `turnUnitsAboutCentre(state, unitIds, turn)`. It is `turnUnits` with the
centre at the mean of the `wheelFrame` corners, not rounded, so the walk, the close-order
re-lay and `state.turn-aligned` come for free.

- The turn is relative, as in `units.wheel`: a group has no single absolute facing to name, and
  a skirmish unit's stands may face different ways.
- Rejected: a `pivot: "centre"` option on `units.wheel`. A wheel and a turn about the centre are
  different moves in the games, and a third pivot value would blur `state.wheel-units` and its
  feedback (the wheel arc and label make no sense at the centre).
- Rejected: one `unit.rotate` per unit. That is several history steps, each unit would turn
  about its own centre instead of the block's, and units would block each other part-way.
- Rejected: turning about the mean of the unit centres. The frame centre is where the rotate
  handle sits and what the player sees as the block's middle. For a line of equal units the two
  are the same.

### 2. Shift chooses between two lines (`drag.sideways`)

`drag.ts` keeps `axis` (the facing line, fixed at the press). On every pointer move with
Shift, `nextDelta` computes the target's components along `axis` and across it (R =
`axis + 900`). It uses `axis + 900` as the line's facing when the across component's magnitude
exceeds the along component's by more than 0.1 mm, and `axis` otherwise. Pass that line facing
to `straightOffset` and to `snapOf`'s `{ axis }`. The line is a pure function of the current
target, so no state is added. Pressing Shift or moving the pointer re-runs it (the drag already
re-evaluates on a Shift change).

- `straightOffset` already takes any facing, and the snap search already works on an
  edge-facing line either way along it. A sideways line is just the facing turned 90°, so core
  doesn't change.
- The 0.1 mm margin makes an even split (a 45° pointer, as in `drag.straight#turned` and
  `drag.straight#edge`) keep to the facing line despite floating-point noise in sines and
  cosines.
- Rejected: locking the line at the first movement. The live choice is what was agreed. It
  needs no extra state, and releasing and re-pressing Shift is unnecessary to correct a wrong
  start.

### 3. A block turn target (`rotate.block-handle`, `rotate.block-drag`, `rotate.block-keys`)

`TurnTarget` gains `{ kind: "units"; unitIds }`. `turnTarget` returns it when several units are
selected and `wheelTarget` accepts them, that is when they share a facing. One unit stays
`{ kind: "unit" }`, so `unit.rotate` and its scenarios don't change.

In `logic/rotate.ts`:

- `members` for a block is every listed unit's stands, unit by unit in `standIds` order.
- `turnCentre` for a block is the frame centre. `handlePose` then needs no change: its "15 mm
  beyond the farthest footprint point against the facing" is exactly 15 mm beyond the frame's
  rear.
- `turnedStands` for a block computes the turn as the shorter signed difference from `start`
  to the pointer's bearing. A difference of exactly ±1800 is +1800. The turned stands come from
  `turnUnitsAboutCentre`.
- `releaseTurn` for a block emits `units.turn` with the drawn turn, read back as the first
  stand's facing change. A walk that stopped short therefore releases what is drawn (the same
  rule `reduceWheel` follows).

`turnForKey` in `turn-keys.ts` returns `units.turn` with ±150 or ±10 for a block target.
Rejected: a separate block-turn controller. `rotate-controller.ts` already owns press, Shift,
Escape, busy and the cursors, so a new target kind gets all of them unchanged.

### 4. Names for tests

The block handle is the existing rotate handle object, so tests find it as they find a single
unit's. Store-level tests assert `units.turn` and its args.

## Risks / Trade-offs

- [A Shift drag near 45° may flicker between lines as the hand shakes] → this is accepted. The
  0.1 mm margin only breaks exact ties. A wider dead zone would make small sideways steps
  awkward, and the player sees the line the stands are on.
- [The block handle and the wheel handles share the rear edge] → the rotate ball sits 15 mm
  behind the middle, and each wheel ball 10.6 mm behind and outside a corner. For a frame 25 mm
  wide they are already about 23.5 mm apart, and wider frames only spread them further, well
  clear of the 6 mm hit radius.
- [Turning one unit with the block handle is not possible] → one unit keeps `unit.rotate` about
  its own centre, which for a single unit is what players expect.

## Migration Plan

None. The new command is additive, and old saved games and logs load unchanged.

## Ticket shape

Shift-sideways (app only) can start at once. `units.turn` in core comes next, and the block
rotate target in the app (handle, drag and keys) is blocked by it.

## Architecture changes

When archiving, add `units-turn` to the command list, `turnUnitsAboutCentre` beside
`wheelUnits`, the block `TurnTarget`, and the Shift line choice to the drag notes.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add two close-order units of 3 "Square 25 mm" stands side by side, facing the same way. Click
one and Shift+click the other. A rotate handle appears behind the middle of the pair: drag it,
and the pair turns about its centre as one. Press E, and it turns 15° more. Then Shift-drag a
stand of the pair to the side: the pair slides straight left or right. Drag the pointer back
ahead of it, and the pair moves straight forward instead.
