## MODIFIED Requirements

### Requirement: [camera.model] The camera orbits a focus point on the table
The camera SHALL be described by a focus point `(x, y)` on the table plane (mm, game-state
coordinates), a distance from it (mm), a yaw (compass direction it looks: 0° north, 90° east,
in [0°, 360°)) and a pitch (angle from straight down: 0° is top-down). Its vertical field of
view SHALL be 45°. At every pitch, top-down included, the yaw's direction points up the screen.

#### Scenario: [camera.model#pose] Camera position from its parameters
- **GIVEN** focus (100, 50), distance 1000 mm, yaw 0° and pitch 20°
- **WHEN** the camera is placed
- **THEN** its eye is at x = 100, y = 50 − 1000·sin 20° ≈ −292.0 and height 1000·cos 20° ≈
  939.7 mm, looking at (100, 50, 0), within 0.1 mm

#### Scenario: [camera.model#top-down] Yaw turns a top-down view
- **GIVEN** a 3D view 1280 × 720 px with focus (0, 0), distance 1000 mm, yaw 90° and pitch 0°
- **WHEN** the camera is placed
- **THEN** table point (100, 0) appears straight above the view's centre and table point
  (0, 100) to its left, each within 1 px of the vertical or horizontal line through the centre

#### Scenario: [camera.model#readonly] Camera moves never change the game
- **GIVEN** a new game
- **WHEN** the camera is panned, orbited, zoomed and reset
- **THEN** no command is applied and the game state is unchanged
