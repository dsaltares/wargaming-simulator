# Spec Delta

## MODIFIED Requirements

### Requirement: [select.click] Clicking selects one stand
The selection SHALL be units, stands or loose tokens (`loose.select`), never mixed. Outside
measure and terrain modes, a left click (press and release without moving, Ctrl not held) on a
stand SHALL make its unit the only selected unit, or, with Alt held, the stand the only
selected stand. A click on empty table, or Escape with no drag, turn, menu or dialog in
progress, SHALL clear the selection. A left-drag starting on empty table selects as
`select.box` says. Selecting applies no command.

#### Scenario: [select.click#select] Click a stand
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is clicked
- **THEN** only `A`'s unit is selected and no command has been applied

#### Scenario: [select.click#empty] Click empty table
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the table at (-500, 300) is clicked
- **THEN** nothing is selected

#### Scenario: [select.click#empty-drag] Dragging empty table keeps the selection
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the left button is pressed with Shift held over table point (-500, 300), dragged
  200 px right and released
- **THEN** the unit is still selected and no command has been applied

#### Scenario: [select.click#escape] Escape clears
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** Escape is pressed
- **THEN** nothing is selected

#### Scenario: [select.click#ctrl] Ctrl+click does not select
- **GIVEN** a new game in the default view with nothing selected
- **WHEN** the stand is clicked with Ctrl held
- **THEN** nothing is selected

#### Scenario: [select.click#unit] Clicking one stand selects its whole unit
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** the selection is the regiment's unit

#### Scenario: [select.click#alt] Alt+click selects one stand
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  unit selected
- **WHEN** `S5` is clicked with Alt held
- **THEN** the selection is the stand `S5` alone

### Requirement: [drag.cursor] The cursor shows that stands can be grabbed
Outside measure and terrain modes, the pointer cursor SHALL be `grab` while over a stand or a loose
token and no drag is in progress, `grabbing` during a drag of stands or loose tokens, and the default cursor elsewhere and
throughout a box drag (`select.box`).

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`

#### Scenario: [drag.cursor#loose] Cursor over a loose token
- **GIVEN** the default view of a new game with a loose token at (200, 0)
- **WHEN** the pointer moves over the token, then presses the left button and moves, then
  releases over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

### Requirement: [drag.empty-table] Left-dragging empty table moves nothing
A left-button drag that starts on the table outside every stand and loose token SHALL neither move the camera
nor apply any command. It selects as `select.box` says.

#### Scenario: [drag.empty-table#noop] Drag on empty table
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** no command is applied and the camera's focus, distance, yaw and pitch are unchanged

### Requirement: [select.box] Left-dragging empty table draws a selection box
Outside measure mode, a left press without Ctrl over the table plane, not over a stand, a loose
token or the rotate handle, then pointer movement SHALL draw a selection box: the rectangle on
screen, aligned with the view, from the pressed table point's place on screen to the pointer.
The pressed corner stays on its table point as the camera moves, and edge panning continues. A
release, even outside the window, selects (`select.box-catch`); Escape ends the box. A box
applies no command.

#### Scenario: [select.box#drawn] The box follows the pointer
- **GIVEN** a new game in the default view
- **WHEN** the left button is pressed over table point (-500, 300) and the pointer moves to the
  screen point over table point (-300, 100), with the button still held
- **THEN** a selection box is shown whose opposite corners are the screen points over
  (-500, 300) and (-300, 100), each within 1 px
- **AND** no command has been applied and the camera's focus, distance, yaw and pitch are
  unchanged

#### Scenario: [select.box#escape] Escape cancels the box
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0) in two units, and `B`'s unit selected
- **WHEN** the left button is pressed over table point (-100, 100), the pointer moves to the
  screen point over (100, -100), Escape is pressed, and then the button is released
- **THEN** no selection box is shown after Escape, the selection is `B`'s unit, and no command
  has been applied

#### Scenario: [select.box#release-outside] Release outside the window
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0), nothing
  selected, and a box dragged from the screen point over table point (-100, 100) to the one
  over (100, -100)
- **WHEN** the pointer leaves the browser window and the button is released there
- **THEN** `A`'s unit is selected and no selection box is shown

#### Scenario: [select.box#edge-pan] The box grows while the view pans
- **GIVEN** a 3D view 1280 × 720 px with focus (-500, 0), distance 1000 mm, yaw 0° and pitch 0°,
  and a game with one 25 × 25 mm rect stand `A` at (600, 50), nothing selected
- **WHEN** the left button is pressed over table point (-400, 100), the pointer moves to
  x = 1270 px at mid-height and rests there for 1 s with the button held, and is released
- **THEN** before release the focus has moved east and the box's pressed corner is at the
  screen point over table point (-400, 100) within 1 px
- **AND** after release `A`'s unit is selected

#### Scenario: [select.box#off-table] A press beyond the table edge starts a box
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (890, 0), nothing
  selected
- **WHEN** the left button is pressed over table plane point (930, 30), beyond the table, the
  pointer moves to the screen point over (850, -30) and is released
- **THEN** `A`'s unit is selected

### Requirement: [select.box-catch] A box selects the units or stands it catches
On release, a stand SHALL be caught when its centre on the table appears on screen in the box
or on its border. Without Alt the box selects the units holding a caught stand; with Alt,
the caught stands. Without Shift these replace the selection; an empty box clears it. With
Shift they are added after it and none is removed, unless the selection is of another kind
(units, stands or loose tokens), which they replace. New units join in game order; new stands
by unit in game order, then unit order.

#### Scenario: [select.box-catch#units] A box selects the units it catches
- **GIVEN** the default view of a game whose units, in this order, hold the 25 × 25 mm rect
  stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0), with `C`'s unit selected
- **WHEN** a box is dragged from the screen point over table point (-300, 100) to the one over
  (50, -100) and released
- **THEN** the selection is the units of `A` and `B`, in that order, and no command has been
  applied

#### Scenario: [select.box-catch#regiment] One caught stand selects its whole regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, nothing
  selected
- **WHEN** a box is dragged from the screen point over table point (-20, -40), off every base,
  to the one over (10, -70) and released, catching only `S7`
- **THEN** the selection is the regiment's unit and all seven stands have a highlight

#### Scenario: [select.box-catch#alt] Alt boxes stands
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  unit selected
- **WHEN** a box is dragged with Alt held from the screen point over table point (70, -20), off
  every base, to the one over (20, -45) and released
- **THEN** the selection is the stands `S5` and `S6`, in that order

#### Scenario: [select.box-catch#empty] A box over nothing clears the selection
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** a box is dragged from the screen point over table point (-500, 300) to the one over
  (-300, 100) and released
- **THEN** nothing is selected

#### Scenario: [select.box-catch#shift] Shift adds after the selection
- **GIVEN** the game of `select.box-catch#units` in the default view, with `C`'s unit and then
  `A`'s unit selected
- **WHEN** a box is dragged with Shift held from the screen point over table point (-300, 100)
  to the one over (50, -100) and released
- **THEN** the selection is the units of `C`, `A` and `B`, in that order

#### Scenario: [select.box-catch#shift-kind] Shift with units replaces a stand selection
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` and a
  one-stand unit whose 25 × 25 mm rect stand `B` is at (200, 0), with the stand `S1` selected
- **WHEN** a box is dragged with Shift held from the screen point over table point (150, 50)
  to the one over (250, -50) and released
- **THEN** the selection is `B`'s unit alone

#### Scenario: [select.box-catch#screen] The box is a rectangle on screen
- **GIVEN** a game with one-stand units holding 25 × 25 mm rect stands `A` at (0, 80) and `B`
  at (70, 70), seen with focus (0, 0), distance 1000 mm, yaw 45° and pitch 0°
- **WHEN** a box is dragged from the screen point over table point (-100, 0) to the one over
  (100, 0) and released
- **THEN** the selection is `A`'s unit alone: on the table the box covers the square with
  corners (-100, 0), (0, 100), (100, 0) and (0, -100)
