## MODIFIED Requirements

### Requirement: [camera.pan-bounds] The focus stays over the table
Panning and zooming SHALL never put the focus outside the table or the strip south of it that
reaches the dice tray's far edge (`dice.tray`): x stays within [−914.5, 914.5] and y within
[−839.5, 609.5] mm for the 1829 × 1219 mm table.

#### Scenario: [camera.pan-bounds#east] Panning past the east edge
- **GIVEN** focus (900, 0), distance 1000 mm, yaw 0°
- **WHEN** D is held for 1 s
- **THEN** the focus is at (914.5, 0)

#### Scenario: [camera.pan-bounds#tray] Panning south reaches the dice tray
- **GIVEN** focus (0, −700), distance 1000 mm, yaw 0°
- **WHEN** S is held for 1 s
- **THEN** the focus is at (0, −839.5)
