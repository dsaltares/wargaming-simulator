# Spec Delta

## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar across the top of the window, above the 3D view, with the
"Add stand" menu and the "Delete" button at its left end, and the "Reset view" button and a
"Theme" menu at its right end. The page title SHALL be "Wargaming Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar spans the window's top, containing a button named "Reset view" and a button
  named "Theme"
- **AND** the 3D view fills the rest of the window, from the toolbar's bottom edge to the
  window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar contains a button named "Add stand" and a button named "Delete", both
  left of the "Reset view" button

## ADDED Requirements

### Requirement: [shell.stand-controls] Stand controls need the 3D view
When the 3D view is missing (`table.webgl-missing`), the "Add stand" and "Delete" buttons
SHALL be disabled, and the rest of the toolbar SHALL keep working.

#### Scenario: [shell.stand-controls#no-webgl] No WebGL 2
- **GIVEN** a browser where creating a WebGL 2 context returns nothing
- **WHEN** the app loads
- **THEN** the "Add stand" and "Delete" buttons are disabled
- **AND** the theme menu can still be opened

### Requirement: [add.menu] The "Add stand" menu lists preset bases
The "Add stand" menu SHALL list preset bases grouped by shape, then a "Custom…" item. A rect
label reads frontage × depth. An oval label reads long × short, and its long side runs from
front to back.

#### Scenario: [add.menu#presets] Presets and their bases
- **WHEN** the "Add stand" menu is opened
- **THEN** it lists, in this order, these items, each adding a stand with the base shown
  (`w` width, `d` depth, `⌀` diameter, all mm), then "Custom…":
  - "Square 20 mm" rect w 20 d 20; "Square 25 mm" rect w 25 d 25; "Square 40 mm" rect w 40
    d 40; "Square 50 mm" rect w 50 d 50
  - "Rect 25 × 50 mm" rect w 25 d 50; "Rect 40 × 15 mm" rect w 40 d 15; "Rect 40 × 20 mm"
    rect w 40 d 20; "Rect 40 × 30 mm" rect w 40 d 30
  - "Round 25 mm" ⌀ 25; "Round 32 mm" ⌀ 32; "Round 40 mm" ⌀ 40; "Round 50 mm" ⌀ 50;
    "Round 60 mm" ⌀ 60
  - "Oval 60 × 35 mm" oval w 35 d 60; "Oval 75 × 42 mm" oval w 42 d 75; "Oval 90 × 52 mm" oval
    w 52 d 90; "Oval 105 × 70 mm" oval w 70 d 105

### Requirement: [add.place] A new stand goes at the centre of the view
Adding a stand SHALL apply one `stand.add` with a new ID and facing 0, centred on the camera's
focus rounded to whole mm. If the base would be off the table or overlap a stand there, it goes
to a free on-table spot within 5 mm of the nearest one. The new stand becomes the only selected
stand. If no spot is free, no command is applied and a message says so.

#### Scenario: [add.place#focus] Added at the focus
- **GIVEN** a new game with the camera's focus at (300.4, 199.6)
- **WHEN** "Round 32 mm" is chosen in the "Add stand" menu
- **THEN** exactly one `stand.add` command is applied, adding a stand with base
  `{ shape: "round", diameter: 32 }` centred at (300, 200) facing 0 and a new 21-character ID
- **AND** the new stand is the only selected stand

#### Scenario: [add.place#nearest] Moved aside when the focus is taken
- **GIVEN** a new game with the camera's focus at (0, 0)
- **WHEN** "Square 25 mm" is chosen in the "Add stand" menu
- **THEN** a stand is added whose centre is from 25 to 30 mm from (0, 0) and whose base does
  not overlap the first stand's

#### Scenario: [add.place#full] No room on the table
- **GIVEN** a game whose only stand has a rect base 1829 mm wide and 1219 mm deep at (0, 0)
- **WHEN** "Round 25 mm" is chosen in the "Add stand" menu
- **THEN** no command is applied
- **AND** the message "No free space on the table for this stand." is shown

### Requirement: [add.custom] A custom stand of any size
"Custom…" SHALL open a "Custom stand" dialog with a shape choice (Rectangle, Round or Oval;
Rectangle first) and size fields in whole mm: Width and Depth for Rectangle and Oval, Diameter
for Round. A size that is not a whole number from 1 to 300 shows "Enter a whole number from 1
to 300." and disables "Add". "Add" adds the stand (`add.place`); "Cancel" or Escape adds none.

#### Scenario: [add.custom#rect] A custom rectangle
- **GIVEN** a new game with the camera's focus at (300, 200)
- **WHEN** "Custom…" is chosen, Width 40 and Depth 30 are entered and "Add" is clicked
- **THEN** the dialog closes and one `stand.add` command adds a stand with base
  `{ shape: "rect", width: 40, depth: 30 }` at (300, 200)

#### Scenario: [add.custom#round] A custom round base
- **GIVEN** a new game with the camera's focus at (300, 200)
- **WHEN** "Custom…" is chosen, Round is picked, Diameter 45 is entered and "Add" is clicked
- **THEN** one `stand.add` command adds a stand with base `{ shape: "round", diameter: 45 }`

#### Scenario: [add.custom#invalid] Invalid sizes
- **GIVEN** the "Custom stand" dialog with Rectangle picked and Depth 30
- **WHEN** Width is set to each of `0`, `12.5`, `301` and an empty value
- **THEN** each time the message "Enter a whole number from 1 to 300." is shown and "Add" is
  disabled

#### Scenario: [add.custom#cancel] Cancel adds nothing
- **GIVEN** the "Custom stand" dialog with valid sizes
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL apply one `stands.remove` with
every selected stand, which clears the selection. With nothing selected the button is disabled
and the keys do nothing; the keys also do nothing while a menu or dialog is open or a drag or
turn is in progress.

#### Scenario: [delete.selected#button] Delete two of three
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at (-200, 0) and `C` at
  (200, 0), with `A` and `C` selected
- **WHEN** the "Delete" button is clicked
- **THEN** exactly one `stands.remove` command naming `A` and `C` is applied, only `B` is left,
  and nothing is selected

#### Scenario: [delete.selected#keys] Delete and Backspace keys
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at (-200, 0), with `A`
  selected
- **WHEN** Backspace is pressed, then `B` is clicked and Delete is pressed
- **THEN** two `stands.remove` commands are applied and the game has no stands

#### Scenario: [delete.selected#nothing] Nothing selected
- **GIVEN** a new game with nothing selected
- **WHEN** the toolbar is shown and Delete is pressed
- **THEN** the "Delete" button is disabled and no command is applied

#### Scenario: [delete.selected#dialog] Typing in the dialog does not delete
- **GIVEN** a new game with its stand selected and the "Custom stand" dialog open
- **WHEN** Backspace is pressed in the Width field
- **THEN** no command is applied and the stand still exists
