# Proposal

## Why

Players tried wheeling (archived `2026-12-17-wheeling`) and found four problems:

- The wheel handles float 15 mm behind and 15 mm out from the rear corners. They don't read as
  belonging to the corners they swing.
- Every unit handle's stick points away from the unit, with the ball next to the unit. A
  handle should reach out from the unit to its ball.
- A wheeled regiment ends up with its stands visibly out of line. Positions are whole mm, so
  at angled facings neighbours are up to 1.2 mm out. With tenth-mm-positions (#286) this drops
  to 0.12 mm, but nothing guarantees it for every turn.
- Shift snaps a wheel to 15° steps. A wheel is measured by how far the travelling corner moves,
  so the snap should land on whole inches or centimetres.

## What Changes

- **Wheel handles at the corners.** Each wheel handle's stick starts at its rear corner and runs
  15 mm back and out at 45°, with the ball at its end. Pressing the ball still wheels as before.
- **Sticks reach from what they turn.** On every handle (unit, stand, wheel and terrain rotate
  handles) the stick runs from the edge of what it turns to the ball, and the ball is the end
  away from it. Ball positions don't change except the wheel handles'.
- **Turned regiments stay aligned.** After `unit.rotate` or `units.wheel`, every stand of a
  close-order unit lies within 0.05 mm per axis of its exact slot, so neighbours are in line to
  within 0.1 mm. This builds on tenth-mm-positions' 0.1 mm grid and adds no new rounding.
- **Shift snaps the wheeled distance.** With Shift held, the arc the travelling corner moves is
  rounded to the nearest whole inch or centimetre (the chosen units), and the turn becomes the
  nearest 0.1° for that arc, capped at 180°. The label then reads `1.0"`, `2.0"` and so on. No
  15° steps while wheeling. The rotate handle keeps its 15° Shift steps.
- `wheel.drag` is replaced by `wheel.swing` and `wheel.snap`, because its scenario
  "Tenths of a degree, or 15° with Shift" can't keep its title.

## Out of scope

- Positions finer than 0.1 mm, or facings finer than 0.1°. A snapped wheel is within
  0.05° × the frame's width of the whole unit (under 0.5 mm for a 500 mm line).
- Alignment between stands of different units beyond what the turn already gives: each unit's
  first stand lands within 0.05 mm per axis of its exact turned place.
- Moving the rotate handle's ball, the hit radius, or the handle's look apart from the stick.
- Keyboard wheeling and Q/E turns.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: a new requirement that rotated and wheeled units stay aligned
  (`state.turn-aligned`).
- `table-view`: wheel handle positions (`wheel.handles`), the drag that swings units
  (`wheel.swing`, replacing `wheel.drag`), the distance snap (`wheel.snap`), the release and
  feedback scenarios that name handle positions (`wheel.release`, `wheel.feedback`), and the
  handle stick (`rotate.stick`).

## Impact

- `packages/core`: no behaviour change once tenth-mm-positions has merged; tests for
  `state.turn-aligned` sweep every turn through `rotateUnit` and `wheelUnits`.
- `packages/app`: `logic/wheel.ts` (handle poses, Shift snap), `renderer/rotate-handle.tsx`
  (stick direction), `renderer/rotate-controller.ts` and `renderer/wheel-turns.ts` (handle
  facing), and the wheel tests that use the old handle positions.
- Depends on tenth-mm-positions (#286) merging first. Saved games are unchanged.
