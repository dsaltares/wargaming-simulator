## MODIFIED Requirements

### Requirement: [pack.hidden] What a Triumph! game hides
A Triumph! game SHALL NOT show the "Units" submenu, "Group", "Reform…", "Remove a casualty",
"Remove casualties…" or "Ungroup", and the X key does nothing. "Edit unit" holds only
"Rename…" and "General" (`troop.menu`). `army.delete` changes what "Delete" does. Hidden items are absent, not disabled.
Where another requirement shows or binds something this capability hides or changes, it
holds for Generic games only.

#### Scenario: [pack.hidden#game-menu] The Game menu
- **GIVEN** a new Triumph! game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load
  game…", "Players…", "Armies…", "Table", "Theme" and "Home"

#### Scenario: [pack.hidden#edit-menu] The Edit menu
- **GIVEN** a Triumph! game with one unit, selected
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Clipboard", "Cut", "Copy", "Paste", the
  heading "Select", "Select all", "Deselect all", the heading "Unit", "Edit unit", "Player",
  "Take off the table", the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" is enabled and opens a submenu holding only "Rename…" and
  "General", in that order

#### Scenario: [pack.hidden#x-key] X removes nothing
- **GIVEN** a Triumph! game with one unit, selected, in the default view
- **WHEN** X is pressed, then Delete
- **THEN** no command is applied after X, and one `units.remove` after Delete
