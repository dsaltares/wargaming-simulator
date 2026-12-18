# Spec Delta

## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar across the top of the window, above the 3D view. At its left end
are the "Game" menu, the "Table" menu, the "Select" menu, the "Add unit" button, the "Group"
button, the "Edit unit" menu, and the "Delete", "Ruler", "Range", "Terrain", "Add terrain",
"Edit terrain", "Dice", "Tokens" and "Snap" buttons. At its right end are the "Undo" and "Redo" buttons, the
"Reset view" button, a "Units" menu and a "Theme" menu. The page title SHALL be "Wargaming
Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar spans the window's top, containing a button named "Reset view" and a button
  named "Theme"
- **AND** the 3D view fills the rest of the window, from the toolbar's bottom edge to the
  window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar contains buttons named "Add unit", "Group", "Edit unit" and "Delete", all
  left of the "Reset view" button

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Game", "Table", "Select", "Add
  unit", "Group", "Edit unit", "Delete", "Ruler", "Range", "Terrain", "Add terrain", "Edit
  terrain", "Dice", "Tokens", "Snap", "Undo", "Redo", "Reset view", "Units" and "Theme"
