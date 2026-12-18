## MODIFIED Requirements

### Requirement: [camera.edge-pan] The screen edges pan the view
While a stand, a terrain piece, a selection box or a measurement is being dragged and the
pointer is within 16 px of an edge of the 3D view, the focus SHALL move toward that edge (top is
forward, bottom is back) at the key-pan speed; in a corner it moves diagonally at that speed.
At any other time, a turn or a wheel included, the edges pan nothing. Edge panning SHALL stop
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

## ADDED Requirements

### Requirement: [camera.drag-pan] Dragging grabs and pans the table
Dragging with the middle button, or with the left button while Space is held, anywhere on the
3D view SHALL pan the view so the table-plane point under the pointer at the press stays under
the pointer, within `camera.pan-bounds`. Yaw, pitch and distance stay the same, and nothing
else starts: no stand or piece moves, nothing is selected, measured or drawn. It works in every
mode. While the pointer is above the horizon, the view holds still.

#### Scenario: [camera.drag-pan#middle] Middle-dragging the table
- **GIVEN** a new game in a 3D view 1280 × 720 px, with focus (0, 0), distance 1000 mm, yaw 0°
  and pitch 0°
- **WHEN** the middle button is dragged from (640, 360) to (740, 360) px and released
- **THEN** the focus is at (-115.1, 0) within 1 mm, yaw, pitch and distance are unchanged, and
  no command was applied

#### Scenario: [camera.drag-pan#space] Space and left-drag, starting on a stand
- **GIVEN** the view of `camera.drag-pan#middle`, with nothing selected and the stand at (0, 0)
- **WHEN** Space is held, the left button is dragged from (640, 360) to (640, 460) px and
  released, and Space is released
- **THEN** the focus is at (0, 115.1) within 1 mm
- **AND** the stand is still at (0, 0), nothing is selected, and no command was applied

#### Scenario: [camera.drag-pan#bounds] Panning stops at the table's edge
- **GIVEN** the view of `camera.drag-pan#middle` with focus (900, 0)
- **WHEN** the middle button is dragged from (640, 360) to (440, 360) px
- **THEN** the focus is at (914.5, 0)

#### Scenario: [camera.drag-pan#measure] Panning while measuring
- **GIVEN** the view of `camera.drag-pan#middle` with the Ruler tool on
- **WHEN** Space is held and the left button is dragged from (700, 360) to (800, 360) px
- **THEN** the focus has moved west, no ruler is shown, and the Ruler tool is still on

#### Scenario: [camera.drag-pan#horizon] The pointer above the horizon
- **GIVEN** a new game in a 3D view 1280 × 720 px, with focus (0, 0), distance 1000 mm, yaw 0°
  and pitch 80°
- **WHEN** the middle button is pressed at (640, 360) px and the pointer moves straight to
  (640, 100) px, above the horizon
- **THEN** the focus is unchanged

### Requirement: [camera.drag-pan-cursor] The cursor shows a grab
While Space is held with the pointer over the 3D view, the cursor SHALL be `grab`, and while a
drag pan is in progress it SHALL be `grabbing`, whatever is under the pointer. While the pointer
is over the 3D view, Space never presses a focused button or scrolls the page.

#### Scenario: [camera.drag-pan-cursor#states] Cursor through a pan
- **GIVEN** a new game in the default view, with the pointer over the stand
- **WHEN** Space is held, the middle button is pressed and moved, the button is released, and
  Space is released
- **THEN** the cursor is `grab`, then `grabbing`, then `grab`, then `grab` again as `drag.cursor`
  gives over a stand

#### Scenario: [camera.drag-pan-cursor#focused-button] Space doesn't press a focused button
- **GIVEN** a new game where "Ruler" was clicked, so it is focused and the Ruler tool is on
- **WHEN** the pointer moves over the 3D view, and Space is pressed and released
- **THEN** the Ruler tool is still on and "Ruler" is still pressed
