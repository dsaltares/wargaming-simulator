# Spec Delta

## MODIFIED Requirements

### Requirement: [pack.new-dialog-setup] Setting up the battle of a new game
While "Game" is "Triumph!", the "New game" dialog SHALL have the checkbox "Set up the battle", checked each
time the dialog opens. When it is checked, "Create" also starts the "Set up battle" wizard (`tgen.open`) on
the new game. Where another scenario only says that a new Triumph! game is created, it is unchecked.

#### Scenario: [pack.new-dialog-setup#checked] Straight into the wizard
- **GIVEN** the "New game" dialog open on a Generic game
- **WHEN** "Triumph!" is chosen and "Create" is clicked
- **THEN** there was no "Set up the battle" while "Game" was "Generic", and it was checked after the choice
- **AND** a new Triumph! game is shown with the "Set up battle" wizard open at "Topography", and
  "End setup" leaves that game as it was created

#### Scenario: [pack.new-dialog-setup#unchecked] Only the empty table
- **GIVEN** the "New game" dialog open on a Generic game, with "Triumph!" chosen
- **WHEN** "Set up the battle" is unchecked and "Create" is clicked, and "New game" is then chosen again
- **THEN** a new Triumph! game is shown with no dialog open, and in the reopened dialog the checkbox is
  checked
