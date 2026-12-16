# Proposal

## Why

Every game we target limits how far a unit moves, and a move that runs straight ahead is often
a rule of its own. Today a drag shows neither where the unit started nor how far it has gone,
so the player measures first, moves, then measures again. And a hand-drawn move drifts off the
unit's line. This is the first item of the solo sandbox: wheeling, block moves and charges all
build on a move the player can read while they make it.

## What Changes

- **A ghost of the start.** While a drag moves stands (`drag.move`, `drag.alt`), each dragged
  stand is also drawn faintly where it started. A swap drag (`drag.swap`) and a drag that may
  not move anything (`drag.alt#close-order-several`) show no ghost.
- **The distance moved.** During the same drags, a line runs from the grabbed stand's start
  centre to where it is drawn. A label next to the moving stand reads the line's length in the
  chosen units, formatted like the ruler (`measure.format`). It is the distance the move
  command would give, not the distance to the pointer: a move stopped by the table edge or by
  another stand reads short.
- **Shift keeps the move straight.** With Shift held during a drag, the group moves only along
  the grabbed unit's facing line (forward or back), still clamped to the table, where it stops
  on the line, and still stopping short of other stands. Shift is read live, as it is when
  turning (`rotate.drag`). Pressing or releasing it mid-drag redraws the group at once. Shift
  at the press still adds an unselected unit or stand to the selection (`drag.move`,
  `select.toggle`). For an Alt-drag of stands, the line is the grabbed stand's facing.
- The ghost, the line and the label are view state. They disappear on release and on Escape,
  and no new command is added: a straight move is an ordinary `units.move`, `stand.move` or
  `stands.move`.
- The roadmap moves "Regiment composition" to Done and "Movement feedback" to Now.

## Out of scope

- Movement allowances, or warning when a move is too long: that needs game packs.
- Keeping a record of moves after release, or adding up several moves in a turn: that needs
  turns and the command log.
- Wheeling, pivoting, reforming and contact snapping (their own roadmap items).
- Feedback when turning a unit (`rotate.drag`, `rotate.keys`).
- Straight-ahead constraints other than the facing line (sideways, 45°).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `table-view`: the start ghost and the distance line and label while dragging, and Shift
  keeping a drag on the grabbed unit's facing line.

## Impact

- `packages/core`: `model/placement.ts` gains the clamp of an offset along a direction, so a
  straight move stops on its line at the table edge.
- `packages/app`: `logic/drag.ts` (the straight target, and the drag's start for the
  feedback), `drag-input-edge.ts` (Shift on moves and key changes), new meshes for the ghost
  and the move line, a projected move label, and the test bridge.
- The browser test for `drag.move#shift-adds` changes with its scenario (Shift now also
  straightens the move, so it drags straight ahead).
- `docs/roadmap.md`.
