# Proposal

## Why

Selecting a battle line or a whole flank today takes one Shift+click per unit, and picking the
casualties or skirmishers of a unit takes one Alt+Shift+click per stand. Every move of several
units, and every "Group", starts with that chore. Box select is the next item of the solo
sandbox on the roadmap: left-drag on empty table, which does nothing today, draws a selection
box instead.

## What Changes

- **A selection box.** Outside measure mode, a left-drag that starts on empty table (no Ctrl,
  not on a stand or the rotate handle) draws a rectangle on screen from the pressed point to
  the pointer. The pressed corner stays on its table point, so edge panning while dragging
  grows the box past the first view.
- **What it catches.** On release, a stand is caught when its centre is inside the box. Without
  Alt the box selects the units holding a caught stand (one caught stand selects its whole
  regiment, as a click does); with Alt it selects the caught stands.
- **Modifiers.** Without Shift the box replaces the selection, so a box over nothing clears
  it. With Shift it adds to the selection and never removes, switching from stands to units
  (or back) as Shift+click does.
- **Order.** Caught units join the selection in the order the game lists them, and caught
  stands in their units' order, after anything already selected. "Group" lays stands out in
  selection order, so this order is fixed and doesn't depend on the camera.
- **Live preview.** While the box is dragged, the highlight shows the selection a release
  would make. The selection itself changes only on release, and Escape cancels the box and
  leaves the selection as it was.
- **Select all and deselect all.** A new "Select" menu, right after "Game", holds "Select all"
  (every unit, in game order) and "Deselect all", each showing its shortcut. Ctrl+A (Cmd+A on
  macOS) selects all, replacing the browser's own select-all; Escape already deselects all
  (`select.click`). Both work in measure mode, where the selection is kept and highlighted.
- A box drag is a drag: no rotate handle, unit label, turn keys, Delete or undo while it lasts.
  It applies no command.
- `drag.empty-table` is renamed: a left-drag on empty table still never moves the camera
  or applies a command, but it now selects. `select.click#empty-drag` now holds only for
  Shift. `select.highlight` and `drag.cursor` make room for the box.
- The roadmap moves "Box select" to Now, and "Movement feedback" and "Undo, redo, save and
  load" to Done.

## Out of scope

- Lasso or free-form selection.
- Selecting terrain. When a terrain mode comes, "Select all" there should select all terrain
  instead of all units; that change will modify `select.menu` and `select.all-keys`.
- Selecting by unit type, name or side.
- Box select in measure mode: the left button only measures there (`measure.exclusive`).
- Toggling with the box (Shift removes nothing) and boxes that catch only stands wholly
  inside or merely touched.
- Selecting tokens or anything else other than stands, which don't exist yet.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `table-view`: the selection box, what it catches, its live preview, the "Select" menu and
  Ctrl+A, and the requirements the box changes: `drag.empty-table`, `select.click`,
  `select.highlight` and `drag.cursor`.
- `app-shell`: `shell.toolbar` gains the "Select" menu after "Game".
- `camera`: `camera.model` keeps the yaw's direction up the screen at pitch 0°, where a
  top-down view used to ignore the yaw, which `select.box-catch#screen` relies on.

## Impact

- `packages/app`: `logic/` gains a pure box model (the screen rectangle, what it catches, the
  selection it makes) and a `boxed` selection event. `drag-input-edge.ts` starts a box on an
  empty-table press, keeps it through edge pans and ends it on release or Escape. A new DOM
  overlay draws the rectangle, the stand highlights read a preview selection, and the test
  bridge exposes the box. `shell/` gains the "Select" menu, and `logic/game-keys.ts` the
  select-all shortcut.
- No change to `packages/core` or `GameState`: selection is view state.
- Browser tests for `drag.empty-table#noop` and `select.click#empty-drag` change with their
  scenarios.
- `docs/roadmap.md`.
