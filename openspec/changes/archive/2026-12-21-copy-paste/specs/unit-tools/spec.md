# Spec Delta

## MODIFIED Requirements

### Requirement: [unit.casualty] Removing a casualty
"Remove a casualty" in "Edit unit", and the key in the physical X position, SHALL apply one
`stands.remove` naming the last stand in the selected unit's `standIds`. The unit stays
selected while it has stands. The menu item shows the hint "X". The key does nothing unless
exactly one unit is selected, nor while a menu or dialog is open, a drag, turn or box is in
progress, measure or terrain mode is on, or Ctrl or Cmd is held (`clip.keys`).

#### Scenario: [unit.casualty#menu] The rear stand goes
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove a casualty" is chosen in "Edit unit"
- **THEN** exactly one `stands.remove` naming `S7` is applied, `S1` to `S6` have not moved,
  and the regiment is still the only selected unit

#### Scenario: [unit.casualty#key] X removes the next one
- **GIVEN** the regiment of `unit.casualty#menu` after its casualty, still selected, in the
  default view
- **WHEN** X is pressed
- **THEN** exactly one `stands.remove` naming `S6` is applied

#### Scenario: [unit.casualty#last] The last stand takes the unit
- **GIVEN** a new game with its unit selected, in the default view
- **WHEN** X is pressed
- **THEN** one `stands.remove` naming its stand is applied, the game has no units, and nothing
  is selected

#### Scenario: [unit.casualty#ignored] X with no single unit, or measuring
- **GIVEN** the default view of a game with two one-stand units, both selected
- **WHEN** X is pressed; then one unit is selected, measure mode is turned on and X is pressed;
  then measure mode is turned off and X is pressed with Cmd held, on Windows
- **THEN** no command is applied

