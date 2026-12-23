## MODIFIED Requirements

### Requirement: [unit.add-dialog] The "Add unit" dialog
The "Add unit" toolbar button SHALL open an "Add unit" dialog with Name (default
`unit.default-name`), Player (`player.add-field`), Base (a preset of `unit.bases`, default "Square 25 mm", or "Custom" with
a choice of Rectangle (first), Round or Oval and sizes in whole mm: Width and
Depth, or Diameter), Stands (default 10) and Formation (`unit.formation-fields`). "Add" adds the
unit (`unit.add-place`); "Cancel" or Escape adds nothing. Invalid fields
(`unit.form-validation`) disable "Add".

#### Scenario: [unit.add-dialog#defaults] Default values
- **GIVEN** a new game
- **WHEN** "Add unit" is clicked
- **THEN** the dialog shows Name "Unit 2", Player "Player 1", Base "Square 25 mm", Stands 10, Formation "Close
  order" and Files 5, and "Add" is enabled

#### Scenario: [unit.add-dialog#cancel] Cancel adds nothing
- **GIVEN** the "Add unit" dialog with valid values
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied

### Requirement: [unit.group-dialog] Grouping the selected stands
The "Group" toolbar button SHALL be enabled when the selection covers at least two stands
(every stand of each selected unit, or the selected stands), all of one player, and measure mode is
off. Its "Group"
dialog has the Name and Formation fields of `unit.add-dialog`, Files defaulting to min(5, stands). "Group" applies one `unit.group` with a new unit ID and the stands in
selection order (`unit.group-order`), and the new unit becomes the only selected unit. "Cancel"
or Escape groups nothing.

#### Scenario: [unit.group-dialog#regiment] Two units become a regiment
- **GIVEN** a game with one-stand units "Unit 1" (25 × 25 mm rect stand `A` at (0, 0)) and
  "Unit 2" (25 × 25 mm rect stand `B` at (-200, 0)), with "Unit 1" selected and then "Unit 2"
  Shift+clicked
- **WHEN** "Group" is clicked, Close order with 2 files is chosen, and "Group" is clicked in the
  dialog
- **THEN** one `unit.group` is applied whose `standIds` are [`A`, `B`]; `B` is at (25, 0)
- **AND** the game has one unit, named "Unit 3", and it is the only selected unit

#### Scenario: [unit.group-dialog#disabled] Fewer than two stands
- **GIVEN** a new game with its unit selected
- **WHEN** the toolbar is shown
- **THEN** "Group" is disabled

#### Scenario: [unit.group-dialog#players] Units of two players
- **GIVEN** a game with a one-stand unit of "Player 1" and one of "Player 2", both selected
- **WHEN** the "Edit" menu is opened, and again after both units were given to "Player 2"
- **THEN** "Group" is disabled, and then enabled

### Requirement: [unit.label] Hovering a stand shows its unit's name
While the pointer is over a stand and no drag or turn is in progress, a label SHALL show the
name of the stand's unit and of its player, as "<name> — <player>", with its tokens and wounds (`token.label`), centred over the unit's centre (`state.unit-centre`) on screen. A
skirmish unit out of coherency (`state.coherency`) reads "<name> — <player> — out of coherency". The label
is hidden otherwise.

#### Scenario: [unit.label#hover] Name on hover
- **GIVEN** the default view of a new game whose unit is named "Unit 1"
- **WHEN** the pointer moves over the stand, then over empty table
- **THEN** the label reads "Unit 1 — Player 1" while over the stand, and is hidden after

#### Scenario: [unit.label#incoherent] Out of coherency
- **GIVEN** the default view of a game with the out-of-coherency unit of
  `state.coherency#chain`, named "Skinks"
- **WHEN** the pointer moves over its first stand
- **THEN** the label reads "Skinks — Player 1 — out of coherency"

#### Scenario: [unit.label#drag] Hidden while dragging
- **GIVEN** the default view of a new game with the pointer over the stand
- **WHEN** the stand is left-dragged and the button is still held
- **THEN** no label is shown

#### Scenario: [unit.label#player] The other player's unit
- **GIVEN** the default view of a new game whose unit was given to seat 2, whose player is named "Ann"
- **WHEN** the pointer moves over the stand
- **THEN** the label reads "Unit 1 — Ann"
