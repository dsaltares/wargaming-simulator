## MODIFIED Requirements

### Requirement: [shell.toolbar-menus] What the toolbar menus hold
The "Game" menu SHALL hold "New game", "Save game", "Load game…" (`file.menu`), "Players…"
(`player.dialog`), the submenus "Table" (`mat.menu`), "Units" (`measure.units`), "Theme" (`theme.choice`),
then "Home" (`page.leave`). "Add" holds "Add unit" and "Add terrain". "Edit" holds sections headed "Clipboard"
(`clip.menu`), "Select" (`select.menu`), "Unit" with "Group" and submenus "Edit unit" and "Player"
(`player.menu`), "Terrain" with "Edit terrain", then "Delete". All three are always enabled.

#### Scenario: [shell.toolbar-menus#game] The Game menu
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load game…",
  "Players…", "Table", "Units", "Theme" and "Home", and "Table", "Units" and "Theme" open submenus

#### Scenario: [shell.toolbar-menus#add] The Add menu
- **GIVEN** a new game with measure mode on
- **WHEN** the "Add" menu is opened
- **THEN** its items read "Add unit" and then "Add terrain"

#### Scenario: [shell.toolbar-menus#edit] The Edit menu
- **GIVEN** a new game
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Clipboard", "Cut", "Copy", "Paste", the
  heading "Select", "Select all", "Deselect all", the heading "Unit", "Group", "Edit unit",
  "Player", the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" opens a submenu holding "Rename…", "Reform…", "Remove a
  casualty", "Remove casualties…" and "Ungroup"
