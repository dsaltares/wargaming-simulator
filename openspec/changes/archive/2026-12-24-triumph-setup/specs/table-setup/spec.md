## MODIFIED Requirements

### Requirement: [setup.view] The view follows the table's size
When "Apply" changes the table's size, the camera SHALL return to the initial overview of the
new table (`camera.initial`). When undo or redo changes it, the focus is clamped to the new
table's limits (`camera.pan-bounds`). The dice tray follows the west edge (`dice.tray`).

#### Scenario: [setup.view#apply] A 2 × 2 ft table is framed
- **GIVEN** a new game in a 3D view 1280 × 720 px, with the camera panned to focus (500, 200)
- **WHEN** "2 × 2 ft" is applied from the "Table setup" dialog
- **THEN** the focus is (0, 0), yaw 0°, pitch 20°, all four corners of the 610 × 610 mm table
  project inside the view, and `dice-tray` is centred at (−485, 0)

#### Scenario: [setup.view#undo] Undo clamps the focus
- **GIVEN** a game on a 1829 × 1219 mm table, resized by `table.setup` to 610 × 610 mm, then
  undone, with the camera panned to focus (900, 0)
- **WHEN** redo is done
- **THEN** the focus is at (305, 0)
