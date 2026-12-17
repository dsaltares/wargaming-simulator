# Proposal

## Why

Rank-and-flank games move regiments by wheeling: the unit swings about one front corner while
the other front corner travels along an arc, and that arc counts against its move. Today a unit
can only turn about its centre, so players fake a wheel with a turn and a drag and must guess
how far it went. The rotate handle also sits in front of the unit, where it covers the ground
the unit is about to move into.

## What Changes

- A selected unit, or several selected units that all face the same way, shows a wheel handle
  behind each rear corner of the rectangle around their stands. Dragging one swings that side
  about the opposite front corner, as one `units.wheel` command.
- While wheeling, the stands are drawn where the wheel will leave them, ghosts mark where they
  started, and an arc and label show how far the travelling front corner has moved, in the
  chosen units (inches or centimetres). Shift snaps the wheel to 15° steps, and Escape cancels it.
- A new core command `units.wheel` `{ unitIds, pivot, turn }` turns the listed units together
  about the pivot corner. Like a turn, it stops short at the table edge or another stand. It is
  one history step, so undo, redo, save and load need nothing new.
- The rotate handle of a unit or stand moves from in front of it to behind it. Dragging it turns
  the unit to face away from the pointer, so the handle stays under the pointer.

## Out of scope

- Wheel handles for a stand selection (Alt-selected stands) or for units that face different
  ways.
- A rotate handle for several units.
- Terrain's rotate handle, which stays in front of its piece.
- Movement allowances, or limits on how far a unit may wheel. The label informs, and nothing is
  enforced.
- Keyboard wheeling. Q and E still turn about the centre.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: the new `units.wheel` command (`state.wheel-frame`, `state.wheel-units`) and
  its place in `state.unit-commands`.
- `table-view`: the wheel handles, the wheel drag and its feedback (`wheel.handles`,
  `wheel.drag`, `wheel.feedback`), and the rotate handle moved behind (`rotate.handle`,
  `rotate.drag`).

## Impact

- `packages/core`: a `commands/units-wheel.ts` command, the wheel frame and a group turn in
  `model/`, and dispatch in `apply-command.ts`.
- `packages/app`: wheel logic beside `logic/rotate.ts`, handle drawing and picking in the
  renderer, and the arc and label next to the move feedback.
- No new dependencies. Saved games are unchanged.
