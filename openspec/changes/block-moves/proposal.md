# Proposal

## Why

The Old World, Warhammer Armies Project and Triumph! move blocks of units in contact: a line or
column moves straight ahead, back or sideways, wheels about a front corner, or turns about its
own centre. Moving and wheeling a selection of several units already works (`drag.move`,
`wheel.handles`). Two moves are still missing. Shift keeps a drag on the facing line, but only
forward or back, so a sideways step must be done by eye. And only a single unit can turn about
its centre, so a block can't turn in place.

## What Changes

- **Shift moves sideways too.** While Shift is held, a drag keeps to whichever of two lines
  through the grabbed stand is closer to the pointer: the facing line (forward or back), or the
  line across it (left or right). It switches live as the pointer moves. A Shift drag that only
  just favours sideways stays on the facing line, so today's straight drags behave as before.
  Snapping along the line (`snap.straight`) works on either line.
- **A block turns about its centre.** When several units that all face the same way are
  selected, one rotate handle is drawn behind the centre of the frame around them (the frame
  the wheel handles use). Dragging it turns them together about that centre, and Q and E turn
  them 15° (1° with Shift). Each of these is one new core command, `units.turn`
  `{ unitIds, turn }`. It turns the units like `units.wheel` does, with the same contact rules,
  so a turn stops short at the table edge or another stand. It is one step of history.
- With one unit selected, the rotate handle and Q/E still apply `unit.rotate` about the unit's
  own centre, as today.

## Out of scope

- Anything that depends on the units being in base-to-base contact. Any selection of units
  that face the same way moves, wheels and turns as a block, whether or not they touch. There
  is no "select the block" shortcut.
- A rotate handle or Q/E for units that face different ways, or for a selection of several
  stands.
- Feedback while turning (ghosts, an angle label). A turn is drawn as it will end, as today.
- Locking a non-Shift drag to the unit's axes, and diagonal moves.
- Movement allowances. Nothing is enforced.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: the new `units.turn` command (`state.turn-units`, `state.turn-units-errors`),
  its place in `state.unit-commands`, and alignment after a turn (`state.turn-aligned`).
- `table-view`: Shift drags sideways (`drag.straight`, `snap.straight`). A rotate handle and
  Q/E turn several units that face the same way (`rotate.handle`, `rotate.drag`,
  `rotate.keys`). The wheel handles scenario that ruled out a rotate handle for several units
  is updated (`wheel.handles`).

## Impact

- `packages/core`: `commands/units-turn.ts`, a frame-centre turn in `model/placement.ts`
  beside `wheelUnits`, and dispatch in `apply-command.ts`.
- `packages/app`: the Shift axis choice in `logic/drag.ts`, a block turn target in
  `logic/selection.ts`, and its handle, drag and keys in `logic/rotate.ts` and
  `logic/turn-keys.ts`.
- No new dependencies. Saved games and existing commands are unchanged.
