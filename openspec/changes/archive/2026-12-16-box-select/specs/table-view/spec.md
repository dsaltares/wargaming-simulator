## ADDED Requirements

### Requirement: [select.box] Left-dragging empty table draws a selection box
Outside measure mode, a left press without Ctrl over the table plane, but not over a stand or
the rotate handle, followed by pointer movement SHALL draw a selection box: the rectangle on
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
On release, a stand SHALL be caught when its centre, on the table, appears on screen inside the
box or on its border. Without Alt the box selects the units holding a caught stand; with Alt,
the caught stands. Without Shift these replace the selection, so an empty box clears it. With
Shift they are added after it and none is removed; units replace selected stands and stands
replace selected units. New units join in game order; new stands by unit in game order, then
unit order.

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

### Requirement: [select.box-preview] The highlight previews a box's selection
While a box is dragged, the highlight (`select.highlight`) SHALL show the selection a release
at that moment would make; the selection itself changes only on release. As during any drag,
no rotate handle or unit label is shown, and Q, E, Delete, Backspace, undo and redo do
nothing.

#### Scenario: [select.box-preview#live] The highlight follows the box
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0) in two units, and `B`'s unit selected
- **WHEN** a box is dragged from the screen point over table point (-50, 50) to the one over
  (50, -50), with the button still held, and then Escape is pressed
- **THEN** while the button is held only `A` has a highlight and the selection is still `B`'s
  unit
- **AND** after Escape only `B` has a highlight

#### Scenario: [select.box-preview#paused] Stand tools pause during a box
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** a box is dragged from the screen point over table point (-100, 100) to the one over
  (10, -10), over the stand, and E and Delete are pressed with the button still held
- **THEN** while the button is held no rotate handle and no unit label are shown, the cursor
  is `default`, and no command has been applied
- **AND** after release the unit is selected and the rotate handle is drawn

### Requirement: [select.menu] The "Select" menu
The toolbar's "Select" menu SHALL hold "Select all", reading the hint "Ctrl+A" (or "⌘A" on
macOS), and "Deselect all", reading "Esc". "Select all" makes every unit of the game, in game
order, the selection; it is disabled when the game has no units. "Deselect all" clears the
selection; it is disabled when nothing is selected. Both work in measure mode and apply no
command.

#### Scenario: [select.menu#items] Select all, then deselect all
- **GIVEN** the app on Windows with a game whose units, in this order, hold the 25 × 25 mm rect
  stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0), with the stand `A` selected with
  Alt
- **WHEN** the "Select" menu is opened, "Select all" is chosen, the menu is opened again and
  "Deselect all" is chosen
- **THEN** the first time the menu shows "Select all" with "Ctrl+A" and "Deselect all" with
  "Esc", both enabled
- **AND** after "Select all" the selection is the units of `A`, `B` and `C`, in that order, and
  after "Deselect all" nothing is selected, and no command has been applied

#### Scenario: [select.menu#disabled] Nothing to select or deselect
- **GIVEN** a game with no stands, and separately a new game with nothing selected
- **WHEN** the "Select" menu is opened in each
- **THEN** "Select all" is disabled in the first and enabled in the second, and "Deselect all"
  is disabled in both

#### Scenario: [select.menu#measure] Selecting all while measuring
- **GIVEN** a new game in the default view with nothing selected and the Ruler tool on
- **WHEN** "Select all" is chosen in the "Select" menu
- **THEN** the unit is selected and its stand has a highlight, and the Ruler tool is still on

#### Scenario: [select.menu#mac] The hint on macOS
- **GIVEN** the app on macOS
- **WHEN** the "Select" menu is opened
- **THEN** "Select all" reads the hint "⌘A"

### Requirement: [select.all-keys] Ctrl+A selects every unit
Ctrl+A (Cmd+A on macOS) SHALL do what "Select all" does (`select.menu`) and replace the
browser's own select-all. The letter follows whatever the keyboard layout
types, upper or lower case. It works in measure mode, and does nothing during a drag, turn or
box, or while a menu or dialog is open or a form control has focus.

#### Scenario: [select.all-keys#windows] Ctrl+A on Windows
- **GIVEN** the app on Windows with the game of `select.menu#items`, nothing selected
- **WHEN** Ctrl+A is pressed
- **THEN** the selection is the units of `A`, `B` and `C`, in that order, and the key press's
  default action is prevented

#### Scenario: [select.all-keys#mac] Cmd+A on macOS
- **GIVEN** the app on macOS with a new game, nothing selected
- **WHEN** Ctrl+A is pressed, then Cmd+A
- **THEN** nothing is selected after Ctrl+A, and the unit is selected after Cmd+A

#### Scenario: [select.all-keys#paused] Ctrl+A paused
- **GIVEN** the app on Windows with the game of `select.menu#items` in the default view, and
  `A`'s unit selected
- **WHEN** "Rename…" is chosen in "Edit unit" and Ctrl+A is pressed in the Name field; then the
  dialog is cancelled, a box is dragged from the screen point over table point (-500, 300) to
  the one over (-300, 100), and Ctrl+A is pressed with the button still held
- **THEN** the key press's default action is not prevented in the field, and after each press
  the selection is still `A`'s unit alone

## RENAMED Requirements

- FROM: `### Requirement: [drag.empty-table] Left-dragging empty table does nothing`
- TO: `### Requirement: [drag.empty-table] Left-dragging empty table moves nothing`

## MODIFIED Requirements

### Requirement: [drag.empty-table] Left-dragging empty table moves nothing
A left-button drag that starts on the table outside every stand SHALL neither move the camera
nor apply any command. It selects as `select.box` says.

#### Scenario: [drag.empty-table#noop] Drag on empty table
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** no command is applied and the camera's focus, distance, yaw and pitch are unchanged

### Requirement: [select.click] Clicking selects one stand
The selection SHALL be either a set of units or a set of stands, never both. Outside measure
mode, a left click (press and release without moving, Ctrl not held) on a stand SHALL make its
unit the only selected unit, or, with Alt held, make the stand the only selected stand. A click
on empty table, or Escape with no drag, turn, menu or dialog in progress, SHALL clear the
selection. A left-drag starting on empty table selects as `select.box` says. Selecting applies
no command.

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

### Requirement: [select.highlight] Selected stands are highlighted
Every stand of every selected unit, and every selected stand, SHALL be drawn with a highlight
outlining its base, and no other stand has one, except while a box is dragged
(`select.box-preview`). A unit or stand that leaves the game state also leaves the selection.

#### Scenario: [select.highlight#drawn] Highlight follows the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
- **WHEN** `A` is clicked, then `B` is Shift+clicked, then the table at (-500, 300) is clicked
- **THEN** after the first click only `A` has a highlight, after the second both do, and after
  the third neither does

#### Scenario: [select.highlight#removed-unit] Removed units leave the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both units selected
- **WHEN** a `units.remove` command for `A`'s unit is applied to the app's game state
- **THEN** the selection is `B`'s unit

#### Scenario: [select.highlight#unit] A selected unit highlights all its stands
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked, and then `S5` is clicked with Alt held
- **THEN** all seven stands have a highlight after the first click, and only `S5` after the
  second

#### Scenario: [select.highlight#removed] Removed stands leave the selection
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  stands `S1` and `S2` selected
- **WHEN** a `stands.remove` command for `S2` is applied to the app's game state
- **THEN** the selection is the stand `S1`

### Requirement: [drag.cursor] The cursor shows that stands can be grabbed
Outside measure mode, the pointer cursor SHALL be `grab` while over a stand and no drag is in
progress, `grabbing` during a drag of stands, and the default cursor elsewhere and throughout a
box drag (`select.box`).

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`
