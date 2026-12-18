# Spec Delta

## MODIFIED Requirements

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL, outside terrain mode, apply one
`units.remove`, `stands.remove` or `loose.remove` naming every selected unit, stand or loose
token, which clears the selection. With nothing selected, or while measure mode is on, the
button is disabled and the keys do nothing; the keys also do nothing while a menu or dialog is
open or a drag or turn is in progress. In terrain mode they delete terrain
(`terrain-delete.selected`).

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

#### Scenario: [delete.selected#loose] Deleting loose tokens
- **GIVEN** a new game with loose tokens `O` and `X`, both selected
- **WHEN** Delete is pressed
- **THEN** exactly one `loose.remove` naming `O` and `X` is applied, the game has no
  `looseTokens` field, the stand is still there, and nothing is selected
