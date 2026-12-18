# Spec Delta

## MODIFIED Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar 48 px tall across the top of the window, above the 3D view. From
left to right it holds the "Game" menu, the "Undo" and "Redo" buttons, the "Add" and "Edit"
menus, and the "Ruler", "Range", "Terrain", "Dice", "Tokens" and "Snap" buttons; the "Reset
view" button sits at its right end. The page title SHALL be "Wargaming Simulator".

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
  "Edit", "Ruler", "Range", "Terrain", "Dice", "Tokens", "Snap" and "Reset view"
- **AND** the right edge of "Reset view" is within 8 px of the window's right edge
