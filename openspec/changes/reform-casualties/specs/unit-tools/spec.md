## ADDED Requirements

### Requirement: [unit.reform-face] The Face field
The "Reform" dialog (`unit.formation-dialog`) SHALL have a Face field after the formation
fields, with the choices "Front" (the default), "Left", "Right" and "Back", sent as `face`
`front`, `left`, `right` or `back`.

#### Scenario: [unit.reform-face#right] Reform facing right
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", Face is set to "Right" and "Reform" is clicked
- **THEN** Face read "Front" and Files 3 when the dialog opened
- **AND** one `unit.reform` is applied with close order, 3 files and `face` `right`, and the
  stands are where `state.reform#right` puts them

### Requirement: [unit.redress] Redressing a skirmish unit
For a skirmish unit with "Skirmish" chosen, the "Reform" dialog SHALL show a "Redress the
stands" checkbox, ticked when the dialog opens. Ticked, it shows Files (default 3) and
"Reform" sends Files as `stagger`. Unticked, Files is hidden, Face reads "Front" and is
disabled, and no `stagger` is sent. The checkbox is shown in no other case.

#### Scenario: [unit.redress#redress] Redress facing right
- **GIVEN** the skirmish unit of `state.coherency#in`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", Files is set to 1, Face to "Right", and
  "Reform" is clicked
- **THEN** "Redress the stands" was ticked and Files read 3 when the dialog opened
- **AND** one `unit.reform` is applied with `stagger` 1 and `face` `right`, and the stands are
  where `state.reform-skirmish#redress` puts them

#### Scenario: [unit.redress#untick] Unticking keeps the stands
- **GIVEN** the skirmish unit of `state.coherency#in`, selected, with Face set to "Back" in its
  "Reform" dialog
- **WHEN** "Redress the stands" is unticked
- **THEN** Files is hidden, and Face reads "Front" and is disabled

#### Scenario: [unit.redress#close-order] No checkbox for a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", then "Skirmish" is picked
- **THEN** no "Redress the stands" checkbox is shown, before or after picking "Skirmish"

### Requirement: [unit.casualty] Removing a casualty
"Remove a casualty" in "Edit unit", and the key in the physical X position, SHALL apply one
`stands.remove` naming the last stand in the selected unit's `standIds`. The unit stays
selected while it has stands. The menu item shows the hint "X". The key does nothing unless
exactly one unit is selected, nor while a menu or dialog is open, a drag, turn or box is in
progress, or measure or terrain mode is on.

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
- **WHEN** X is pressed; then one unit is selected, measure mode is turned on and X is pressed
- **THEN** no command is applied

### Requirement: [unit.casualties-dialog] Removing several casualties
"Remove casualties…" in "Edit unit" SHALL open a "Remove casualties" dialog with a Casualties
field, default 1. It must be a whole number from 1 to S, the unit's stand count; otherwise
"Enter a whole number from 1 to S." is shown and "Remove" is disabled. "Remove" applies one
`stands.remove` naming the unit's last N stands in `standIds` order. The unit stays selected
while it has stands. "Cancel" or Escape applies none.

#### Scenario: [unit.casualties-dialog#two] Two casualties from the rear
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove casualties…" is chosen in "Edit unit", Casualties is set to 2 and "Remove"
  is clicked
- **THEN** exactly one `stands.remove` naming `S6` and `S7` is applied, `S1` to `S5` have not
  moved, and the regiment is still the only selected unit

#### Scenario: [unit.casualties-dialog#range] Out of range
- **GIVEN** the "Remove casualties" dialog of the 7-stand regiment of `state.close-order#layout`
- **WHEN** Casualties is set to 0, then 8, then 1.5
- **THEN** each time "Enter a whole number from 1 to 7." is shown and "Remove" is disabled

#### Scenario: [unit.casualties-dialog#all] Removing every stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove casualties…" is chosen, Casualties is set to 7 and "Remove" is clicked
- **THEN** one `stands.remove` naming `S1` to `S7` is applied, the game has no units, and
  nothing is selected

#### Scenario: [unit.casualties-dialog#cancel] Cancel removes nothing
- **GIVEN** the "Remove casualties" dialog of the 7-stand regiment of `state.close-order#layout`
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied

## MODIFIED Requirements

### Requirement: [unit.edit-menu] The "Edit unit" menu
The "Edit unit" toolbar menu SHALL be enabled when exactly one unit is selected and measure mode
is off. It holds "Rename…" (`unit.rename-dialog`), "Reform…" (`unit.formation-dialog`),
"Remove a casualty" (`unit.casualty`), "Remove casualties…" (`unit.casualties-dialog`) and
"Ungroup" (`unit.ungroup-action`), which is disabled for a one-stand unit.

#### Scenario: [unit.edit-menu#disabled] Menu and item states
- **GIVEN** a game with two one-stand units
- **WHEN** nothing is selected, then one unit is selected, then both are
- **THEN** "Edit unit" is disabled, then enabled with "Ungroup" disabled, then disabled

### Requirement: [unit.formation-dialog] Changing a unit's formation
"Reform…" SHALL open a "Reform" dialog with the fields of `unit.formation-fields`, starting
from the unit's formation, with Files limited as `unit.files-range` says and close order as
`unit.mixed-bases` says, then Face (`unit.reform-face`). For a close-order unit, Skirmish's
Files defaults to the unit's files and is sent as `stagger`; a skirmish unit sends `stagger`
as `unit.redress` says. "Reform" applies one `unit.reform`; "Cancel" or Escape applies none.

#### Scenario: [unit.formation-dialog#skirmish] Switch to skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen, "Skirmish" is picked and "Reform" is clicked
- **THEN** Files reads 3 before "Reform", and one `unit.reform` is applied with `stagger` 3
  and `face` `front`
- **AND** the unit is skirmish with `chain` 25 and `spread` 229, its stands where
  `state.reform-skirmish#to-skirmish` puts them

#### Scenario: [unit.formation-dialog#skirmish-stays] Changing coherency moves nothing
- **GIVEN** the skirmish unit of `state.coherency#in`, selected
- **WHEN** "Reform…" is chosen, "Redress the stands" is unticked, Spread is set to 10 and
  "Reform" is clicked
- **THEN** one `unit.reform` without `stagger` and with `face` `front` is applied, `spread`
  is 254 and no stand has moved

#### Scenario: [unit.formation-dialog#centre] Forming up keeps the centre
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen, Files is set to 4 and "Reform" is clicked
- **THEN** one `unit.reform` with close order, 4 files and `face` `front` is applied, and the
  stands are where `state.reform#files` puts them
