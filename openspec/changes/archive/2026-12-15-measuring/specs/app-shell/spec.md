# Spec Delta

## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar across the top of the window, above the 3D view, with the
"Add stand" menu, the "Delete" button and the "Ruler" and "Range" buttons at its left end, and
the "Reset view" button, a "Units" menu and a "Theme" menu at its right end. The page title
SHALL be "Wargaming Simulator".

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

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Add stand", "Delete", "Ruler",
  "Range", "Reset view", "Units" and "Theme"

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL apply one `stands.remove` with
every selected stand, which clears the selection. With nothing selected, or while measure mode
is on, the button is disabled and the keys do nothing; the keys also do nothing while a menu or
dialog is open or a drag or turn is in progress.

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
