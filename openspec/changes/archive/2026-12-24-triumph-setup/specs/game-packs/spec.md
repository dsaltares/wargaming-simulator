## ADDED Requirements

### Requirement: [pack.new-dialog-setup] Setting up the battle of a new game
While "Game" is "Triumph!", the "New game" dialog SHALL have the checkbox "Set up the battle", checked each
time the dialog opens. When it is checked, "Create" also opens the "Set up battle" wizard (`tgen.open`) on
the new game. Where another scenario only says that a new Triumph! game is created, it is unchecked.

#### Scenario: [pack.new-dialog-setup#checked] Straight into the wizard
- **GIVEN** the "New game" dialog open on a Generic game
- **WHEN** "Triumph!" is chosen and "Create" is clicked
- **THEN** there was no "Set up the battle" while "Game" was "Generic", and it was checked after the choice
- **AND** a new Triumph! game is shown with the "Set up battle" wizard open at "Topography", and
  cancelling the wizard leaves that game as it was created

#### Scenario: [pack.new-dialog-setup#unchecked] Only the empty table
- **GIVEN** the "New game" dialog open on a Generic game, with "Triumph!" chosen
- **WHEN** "Set up the battle" is unchecked and "Create" is clicked, and "New game" is then chosen again
- **THEN** a new Triumph! game is shown with no dialog open, and in the reopened dialog the checkbox is
  checked

## MODIFIED Requirements

### Requirement: [pack.new-dialog] The "New game" dialog
"New game" SHALL open a dialog titled "New game" with a "Game" list of the packs' names in
order, starting at the current game's pack, and the buttons "Create" and "Cancel". "Create"
closes it and starts a new game with that pack (`file.new-game`). "Cancel" or Escape closes it
and changes nothing. `pack.new-dialog-setup` adds a checkbox for Triumph!.

#### Scenario: [pack.new-dialog#open] Opening the dialog
- **GIVEN** a new Generic game
- **WHEN** "New game" is chosen in the "Game" menu
- **THEN** the "New game" dialog is open, its "Game" list reads "Generic" and offers "Generic"
  and "Triumph!", in that order

#### Scenario: [pack.new-dialog#create] Starting a Triumph! game
- **GIVEN** the "New game" dialog open on a new Generic game
- **WHEN** "Triumph!" is chosen, "Set up the battle" is unchecked and "Create" is clicked
- **THEN** the dialog is closed and a new Triumph! game is shown (`pack.new-game`)
- **AND** when "New game" is chosen again, the "Game" list reads "Triumph!"

#### Scenario: [pack.new-dialog#cancel] Cancel keeps the game
- **GIVEN** the "New game" dialog open on a Generic game, with "Triumph!" chosen
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time, and the game state, history and selection are unchanged

### Requirement: [pack.table-menu] The Table menu in Triumph!
In a Triumph! game the "Table" menu SHALL hold "Set up battle…" (`tgen.open`) and "Terrain card…"
(`card.dialog`) after "Setup…". Both are disabled unless the table is 960 × 640 mm, and "Set up battle…"
also when the game has fewer than two players. A Generic game has neither.

#### Scenario: [pack.table-menu#items] Both games' menus
- **WHEN** the "Table" menu is opened in a new Triumph! game, and in a new Generic game
- **THEN** the first three items are "Setup…", "Set up battle…" and "Terrain card…" in the first,
  all enabled, and the second has no "Set up battle…" or "Terrain card…"

#### Scenario: [pack.table-menu#size] Another table size
- **GIVEN** a Triumph! game on a 1200 × 640 mm table
- **WHEN** the "Table" menu is opened
- **THEN** "Set up battle…" and "Terrain card…" are disabled
