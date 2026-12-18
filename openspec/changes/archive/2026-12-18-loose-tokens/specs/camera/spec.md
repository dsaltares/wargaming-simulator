## MODIFIED Requirements

### Requirement: [camera.edge-pan] The screen edges pan the view
While a stand, a terrain piece, a loose token (`loose.drag`), a selection box or a measurement
is being dragged and the pointer is within 16 px of an edge of the 3D view, the focus SHALL move
toward that edge (top is forward, bottom is back) at the key-pan speed; in a corner it moves
diagonally at that speed. At any other time, a turn or a wheel included, the edges pan nothing. Edge panning SHALL stop
when the pointer leaves the 3D view or the drag ends.

#### Scenario: [camera.edge-pan#right] Pointer at the right edge
- **GIVEN** a 3D view 1280 px wide, focus (0, 0), distance 1000 mm, yaw 0°, and no button held
- **WHEN** the pointer rests at x = 1270 px, mid-height, for 0.5 s
- **THEN** the focus is unchanged

#### Scenario: [camera.edge-pan#outside-zone] Pointer just outside the zone
- **GIVEN** a 3D view 1280 px wide, focus (0, 0), and a drag of the stand in progress
- **WHEN** the pointer rests at x = 1260 px, mid-height, for 0.5 s with the button held
- **THEN** the focus is unchanged

#### Scenario: [camera.edge-pan#left-view] Pointer leaves the view
- **GIVEN** a drag of the stand in progress, with the pointer resting in the right edge zone
  and the focus moving
- **WHEN** the pointer leaves the 3D view
- **THEN** the focus stops moving

#### Scenario: [camera.edge-pan#while-dragging] Edge pan during a stand drag
- **GIVEN** a 3D view 1280 px wide, focus (0, 0), distance 1000 mm, yaw 0°, and a drag of the
  stand in progress
- **WHEN** the pointer rests at x = 1270 px, mid-height, for 0.5 s with the button held
- **THEN** the focus is at (500, 0) within 5%
- **AND** the stand is drawn under the table point now under the pointer, clamped to the table
- **AND** after the button is released, with the pointer still there, the focus stops moving

#### Scenario: [camera.edge-pan#terrain-drag] Edge pan during a terrain drag
- **GIVEN** terrain mode on, a 3D view 1280 px wide, focus (0, 0), distance 1000 mm, yaw 0°,
  and a drag of a `house` at (0, 0) in progress
- **WHEN** the pointer rests at x = 1270 px, mid-height, for 0.5 s with the button held
- **THEN** the focus is at (500, 0) within 5%


#### Scenario: [camera.edge-pan#loose-drag] Edge pan during a loose token drag
- **GIVEN** a 3D view 1280 px wide, focus (0, 0), distance 1000 mm, yaw 0°, and a drag of a
  loose token at (0, 0) in progress
- **WHEN** the pointer rests at x = 1270 px, mid-height, for 0.5 s with the button held
- **THEN** the focus is at (500, 0) within 5%
- **AND** the token is drawn under the table point now under the pointer, clamped to the table
