## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar 48 px tall across the top of the window, above the 3D view. From
left to right it holds the "Game" menu, the "Undo" and "Redo" buttons, the "Add" and "Edit"
menus, and the "Ruler", "Range", "Terrain", "Dice" and "Tokens" buttons; the "Reset view"
button sits at its right end. The page title SHALL be "Wargaming Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar 48 px tall spans the window's top, containing a button named "Reset view"
  and a button named "Game"
- **AND** the 3D view fills the rest of the window, 1280 × 752 px, from the toolbar's bottom
  edge to the window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the "Add" and "Edit" buttons are left of the "Reset view" button
- **AND** the "Add" menu holds "Add unit", and the "Edit" menu holds "Group", "Edit unit" and
  "Delete"

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Game", "Undo", "Redo", "Add",
  "Edit", "Ruler", "Range", "Terrain", "Dice", "Tokens" and "Reset view"
- **AND** the right edge of "Reset view" is within 8 px of the window's right edge

## ADDED Requirements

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
- **AND** "Edit unit" opens a submenu holding "Rename…", "Formation…" and "Ungroup"

### Requirement: [shell.toolbar-names] Toolbar controls keep their names and rules
Where a requirement names a toolbar button or menu, it SHALL mean the control with that label
in `shell.toolbar` or `shell.toolbar-menus`, enabled by the same rules. To click or choose one
that sits in a menu is to open that menu, and its parent for a submenu, and choose it. A
disabled item shows disabled in its menu and does nothing. Choosing an item closes the menus,
and an item that opens a dialog opens it as its button did.

#### Scenario: [shell.toolbar-names#disabled] Disabled items in the Edit menu
- **GIVEN** a new game with nothing selected
- **WHEN** the "Edit" menu is opened
- **THEN** "Select all" is enabled, and "Deselect all", "Group", "Edit unit", "Edit terrain"
  and "Delete" are disabled
- **AND** after the unit is selected and the menu is opened again, "Edit unit" and "Delete" are
  enabled and "Group" is still disabled

#### Scenario: [shell.toolbar-names#dialog] An item opens its dialog
- **GIVEN** a new game
- **WHEN** the "Add" menu is opened and "Add unit" is chosen
- **THEN** no menu is open, and the "Add unit" dialog is open with its Name field reading
  "Unit 2"

### Requirement: [shell.toolbar-icons] Icon buttons with tooltips
Each toolbar button SHALL show an icon and no visible text, with its label as its accessible
name. While the pointer rests on one, even a disabled one, or it has keyboard focus, a tooltip
SHALL show its label, followed in brackets by its shortcut for "Undo" (Ctrl+Z, ⌘Z on macOS),
"Redo" (Ctrl+Shift+Z, ⇧⌘Z on macOS), "Ruler" (M), "Range" (R), "Terrain" (T) and "Reset view"
(Home). The tooltip hides when the pointer leaves or focus moves.

#### Scenario: [shell.toolbar-icons#icons] Icons, not text
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** each of the 11 toolbar buttons holds an `svg` icon and no visible text, and their
  accessible names are the labels of `shell.toolbar#measure-controls`

#### Scenario: [shell.toolbar-icons#tooltip] Name and shortcut
- **GIVEN** the app on Windows
- **WHEN** the pointer rests on "Ruler", then on "Game", then leaves the toolbar
- **THEN** a tooltip reads "Ruler (M)", then "Game", then no tooltip is shown

#### Scenario: [shell.toolbar-icons#disabled] A disabled button's tooltip
- **GIVEN** the app on Windows with a new game, so "Undo" is disabled
- **WHEN** the pointer rests on "Undo"
- **THEN** a tooltip reads "Undo (Ctrl+Z)"

#### Scenario: [shell.toolbar-icons#mac] Shortcuts on macOS
- **GIVEN** the app on macOS
- **WHEN** the pointer rests on "Redo"
- **THEN** a tooltip reads "Redo (⇧⌘Z)"

#### Scenario: [shell.toolbar-icons#focus] Keyboard focus shows the tooltip
- **GIVEN** the app with "Tokens" focused
- **WHEN** Shift+Tab moves the focus to "Dice"
- **THEN** a tooltip reads "Dice"

### Requirement: [shell.toolbar-narrow] The toolbar fits narrow windows
At every window width from 480 px, the toolbar SHALL stay one row 48 px tall with every
toolbar button wholly inside the window, and the page SHALL NOT scroll sideways. The 3D view
fills the window below the toolbar.

#### Scenario: [shell.toolbar-narrow#480] A 480 px window
- **WHEN** the app loads in a window 480 × 800 px
- **THEN** each of the 11 toolbar buttons lies within x 0 to 480 px and y 0 to 48 px
- **AND** the document's scroll width is 480 px, and the 3D view is 480 × 752 px

#### Scenario: [shell.toolbar-narrow#resize] Narrowing the window
- **GIVEN** the app in a window 1280 × 800 px
- **WHEN** the window is resized to 600 × 800 px
- **THEN** each of the 11 toolbar buttons lies within x 0 to 600 px and y 0 to 48 px, and the
  right edge of "Reset view" is within 8 px of the window's right edge
