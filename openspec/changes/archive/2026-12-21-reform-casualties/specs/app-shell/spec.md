## MODIFIED Requirements

### Requirement: [shell.toolbar-menus] What the toolbar menus hold
The "Game" menu SHALL hold "New game", "Save game" and "Load game…" (`file.menu`), then the
submenus "Table" (`mat.menu`), "Units" (`measure.units`) and "Theme" (`theme.choice`). The
"Add" menu holds "Add unit" and "Add terrain". The "Edit" menu holds a section headed "Select"
(`select.menu`), one headed "Unit" with "Group" and the "Edit unit" submenu, one headed
"Terrain" with "Edit terrain", and then "Delete". The three menus are enabled at all times.

#### Scenario: [shell.toolbar-menus#game] The Game menu
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load game…", "Table",
  "Units" and "Theme", and the last three open submenus

#### Scenario: [shell.toolbar-menus#add] The Add menu
- **GIVEN** a new game with measure mode on
- **WHEN** the "Add" menu is opened
- **THEN** its items read "Add unit" and then "Add terrain"

#### Scenario: [shell.toolbar-menus#edit] The Edit menu
- **GIVEN** a new game
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Select", "Select all", "Deselect all",
  the heading "Unit", "Group", "Edit unit", the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" opens a submenu holding "Rename…", "Reform…", "Remove a
  casualty", "Remove casualties…" and "Ungroup"
