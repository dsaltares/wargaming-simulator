## MODIFIED Requirements

### Requirement: [file.menu] The Game menu
The toolbar's "Game" menu SHALL hold the items "New game", "Save game" and "Load game…", in that
order, all enabled at all times, followed by its submenus (`shell.toolbar-menus`). "Save game"
reads the hint "Ctrl+S" and "Load game…" reads "Ctrl+O" (⌘S and ⌘O on macOS).

#### Scenario: [file.menu#items] Menu items
- **GIVEN** the app on Windows
- **WHEN** the "Game" menu is opened, with measure mode on
- **THEN** it shows "New game", "Save game" and "Load game…" in that order, all enabled, and
  then the submenus "Table", "Units" and "Theme"
- **AND** "Save game" reads the hint "Ctrl+S" and "Load game…" reads "Ctrl+O"
