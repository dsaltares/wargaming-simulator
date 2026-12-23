## MODIFIED Requirements

### Requirement: [shell.toolbar-menus] What the toolbar menus hold
The "Game" menu SHALL hold "New game", "Save game" and "Load game…" (`file.menu`), "Players…"
(`player.dialog`), then the submenus "Table" (`mat.menu`), "Units" (`measure.units`) and "Theme" (`theme.choice`). "Add" holds "Add unit" and "Add terrain". "Edit" holds sections headed
"Clipboard" (`clip.menu`), "Select" (`select.menu`), "Unit" with "Group" and the submenus
"Edit unit" and "Player" (`player.menu`), and "Terrain" with "Edit terrain", and then "Delete". All three are always enabled.

#### Scenario: [shell.toolbar-menus#game] The Game menu
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load game…",
  "Players…", "Table", "Units" and "Theme", and the last three open submenus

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

### Requirement: [shell.toolbar-names] Toolbar controls keep their names and rules
Where a requirement names a toolbar button or menu, it SHALL mean the control with that label
in `shell.toolbar` or `shell.toolbar-menus`, enabled by the same rules. To click or choose one
that sits in a menu is to open that menu, and its parent for a submenu, and choose it. A
disabled item shows disabled in its menu and does nothing. Choosing an item closes the menus,
and an item that opens a dialog opens it as its button did.

#### Scenario: [shell.toolbar-names#disabled] Disabled items in the Edit menu
- **GIVEN** a new game with nothing selected and an empty clipboard
- **WHEN** the "Edit" menu is opened
- **THEN** "Select all" is enabled, and "Cut", "Copy", "Paste", "Deselect all", "Group", "Edit
  unit", "Player", "Edit terrain" and "Delete" are disabled
- **AND** after the unit is selected and the menu is opened again, "Cut", "Copy", "Edit
  unit", "Player" and "Delete" are enabled and "Paste" and "Group" are still disabled

#### Scenario: [shell.toolbar-names#dialog] An item opens its dialog
- **GIVEN** a new game
- **WHEN** the "Add" menu is opened and "Add unit" is chosen
- **THEN** no menu is open, and the "Add unit" dialog is open with its Name field reading
  "Unit 2"
