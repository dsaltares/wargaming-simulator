# app-shell delta

## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar across the top of the window, above the 3D view. At its left end
are the "Add unit" button, the "Group" button, the "Edit unit" menu, the "Delete" button and the
"Ruler" and "Range" buttons. At its right end are the "Reset view" button, a "Units" menu and a
"Theme" menu. The page title SHALL be "Wargaming Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar spans the window's top, containing a button named "Reset view" and a button
  named "Theme"
- **AND** the 3D view fills the rest of the window, from the toolbar's bottom edge to the
  window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar contains buttons named "Add unit", "Group", "Edit unit" and "Delete", all
  left of the "Reset view" button

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Add unit", "Group", "Edit unit",
  "Delete", "Ruler", "Range", "Reset view", "Units" and "Theme"

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL apply one `units.remove` naming
every selected unit, or one `stands.remove` naming every selected stand, which clears the
selection. With nothing selected, or while measure mode is on, the button is disabled and the
keys do nothing; the keys also do nothing while a menu or dialog is open or a drag or turn is in
progress.

#### Scenario: [delete.selected#button] Delete two of three
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at (-200, 0) and `C` at
  (200, 0), with the units of `A` and `C` selected
- **WHEN** the "Delete" button is clicked
- **THEN** exactly one `units.remove` command naming those two units is applied, only `B` and
  its unit are left, and nothing is selected

#### Scenario: [delete.selected#keys] Delete and Backspace keys
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at (-200, 0), with `A`'s
  unit selected
- **WHEN** Backspace is pressed, then `B` is clicked and Delete is pressed
- **THEN** two `units.remove` commands are applied and the game has no stands

#### Scenario: [delete.selected#nothing] Nothing selected
- **GIVEN** a new game with nothing selected
- **WHEN** the toolbar is shown and Delete is pressed
- **THEN** the "Delete" button is disabled and no command is applied

#### Scenario: [delete.selected#dialog] Typing in the dialog does not delete
- **GIVEN** a new game with its unit selected and the "Add unit" dialog open
- **WHEN** Backspace is pressed in the Name field
- **THEN** no command is applied and the stand still exists

#### Scenario: [delete.selected#casualty] Removing a casualty from a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, with the stand `S2` selected
- **WHEN** Delete is pressed
- **THEN** exactly one `stands.remove` naming `S2` is applied, `S7` is centred at (25, 0), and
  nothing is selected

## REMOVED Requirements

### Requirement: [add.menu] The "Add stand" menu lists preset bases
**Reason**: The "Add stand" menu is replaced by the "Add unit" dialog.
**Migration**: The presets are listed in the dialog's Base field (`unit.bases`).

### Requirement: [add.place] A new stand goes at the centre of the view
**Reason**: Stands are added only as part of a unit.
**Migration**: A unit goes at the centre of the view (`unit.add-place`).

### Requirement: [add.custom] A custom stand of any size
**Reason**: The "Custom stand" dialog is folded into the "Add unit" dialog.
**Migration**: Choose "Custom" in the dialog's Base field (`unit.add-dialog`).
