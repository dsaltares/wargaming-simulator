# table-view Specification

## Purpose

The table view draws the game state in 3D (the table and the stands on it) and lets the player
move stands with the pointer, turning finished gestures into commands.

## Requirements

### Requirement: [table.render] The table and its stands are drawn from the game state
The 3D view SHALL fill the browser window below the toolbar and draw the table as a flat surface
of the state's width and depth with its top at height 0, and each stand as a base of its
footprint, 3 mm tall, standing on the table at its state position. One edge of the base is
coloured differently to mark the stand's front (the edge it faces).

#### Scenario: [table.render#table] Table size and placement
- **GIVEN** a new game
- **WHEN** the app loads
- **THEN** the scene contains a table whose top face spans x from -914.5 to 914.5 mm and y from
  -609.5 to 609.5 mm at height 0

#### Scenario: [table.render#stand] Stand size and placement
- **GIVEN** a new game
- **WHEN** the app loads
- **THEN** the scene contains one stand base 25 × 25 mm in plan and 3 mm tall, centred at
  (0, 0), resting on the table (bottom at height 0)
- **AND** its front marker is on its north edge

#### Scenario: [table.render#follows-state] View follows state changes
- **GIVEN** the app is showing a new game
- **WHEN** a `stand.move` command moving the stand to (300, -200) is applied to the app's game state
- **THEN** the stand is drawn centred at (300, -200) by the next rendered frame

### Requirement: [table.webgl-missing] Missing 3D support is explained
When the browser cannot create a WebGL 2 context, the app SHALL show the message "This app
needs WebGL 2, which your browser or device doesn't provide." in place of the 3D view, and
the toolbar SHALL still work.

#### Scenario: [table.webgl-missing#message] No WebGL 2
- **GIVEN** a browser where creating a WebGL 2 context returns nothing
- **WHEN** the app loads
- **THEN** the message "This app needs WebGL 2, which your browser or device doesn't provide."
  is visible and no 3D canvas is shown
- **AND** the theme menu can still be opened

### Requirement: [drag.move] Left-dragging a stand moves it
Pressing the left mouse button on a stand and moving the pointer SHALL slide the stand across
the table so that the table point grabbed stays under the pointer. Releasing the button SHALL
apply exactly one `stand.move` command with the stand's final position, rounded to whole mm.

#### Scenario: [drag.move#centre] Drag from the centre
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over the stand's centre, the pointer moves to the screen
  point over table point (300, 0) and the button is released
- **THEN** exactly one `stand.move` command for the stand is applied
- **AND** the stand is centred in the game state at (300, 0) within 2 mm

#### Scenario: [drag.move#offset] Grabbed point stays under the pointer
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (10, 10) (inside the stand, off its
  centre), the pointer moves to the screen point over table point (200, 100) and is released
- **THEN** the stand is centred in the game state at (190, 90) within 2 mm

#### Scenario: [drag.move#preview] The stand follows the pointer before release
- **GIVEN** a drag of the stand in progress from its centre
- **WHEN** the pointer is over table point (150, 50) and the button is still held
- **THEN** the stand is drawn centred at (150, 50) within 2 mm
- **AND** the game state still has the stand at (0, 0) and no command has been applied

#### Scenario: [drag.move#release-outside] Release outside the window
- **GIVEN** a drag of the stand in progress whose stand is drawn at (150, 50)
- **WHEN** the pointer leaves the browser window and the button is released there
- **THEN** exactly one `stand.move` command is applied and the stand is centred in the game state at (150, 50)
  within 2 mm

### Requirement: [drag.clamp] A dragged stand stays on the table
While dragging, the stand SHALL be drawn where the `stand.move` command would place it, so it
stops at the table edge while the pointer keeps going.

#### Scenario: [drag.clamp#east] Dragging past the east edge
- **GIVEN** a drag of the stand in progress from its centre
- **WHEN** the pointer moves to the screen point over table plane point (950, 0), beyond the
  table, and the button is released
- **THEN** during the drag the stand is drawn centred at (902, 0) within 2 mm
- **AND** after release the stand is centred in the game state at (902, 0) within 2 mm

### Requirement: [drag.cancel] A drag can be cancelled or come to nothing
Pressing Escape during a drag SHALL put the stand back where it started and apply no command.
A press and release with no pointer movement SHALL apply no command.

#### Scenario: [drag.cancel#escape] Escape cancels
- **GIVEN** a drag of the stand in progress whose stand is drawn at (150, 50)
- **WHEN** Escape is pressed, then the button is released
- **THEN** the stand is drawn at (0, 0), the stand is at (0, 0) in the game state and no command
  has been applied

#### Scenario: [drag.cancel#click] Click without moving
- **GIVEN** a new game
- **WHEN** the left button is pressed and released over the stand without the pointer moving
- **THEN** no command is applied

### Requirement: [drag.cursor] The cursor shows that stands can be grabbed
The pointer cursor SHALL be `grab` while over a stand and no drag is in progress, `grabbing`
during a drag, and the default cursor elsewhere.

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`

### Requirement: [drag.empty-table] Left-dragging empty table does nothing
A left-button drag that starts on the table outside every stand SHALL neither move the camera
nor apply any command.

#### Scenario: [drag.empty-table#noop] Drag on empty table
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** no command is applied and the camera's focus, distance, yaw and pitch are unchanged
