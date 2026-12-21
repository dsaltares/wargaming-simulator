# camera Specification

## Purpose

The camera lets the player look around the table the way RTS games do: pan with the keyboard
or the screen edges, orbit with the right mouse button, zoom with the wheel, and reset to an
overview. It is view state only and never changes the game state.

## Requirements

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

### Requirement: [camera.initial] The view starts as a near top-down overview
On load, and whenever the view is reset, the camera SHALL have focus (0, 0), yaw 0° (seen from
the south long edge), pitch 20°, and the distance at which the whole table just fits the 3D view.

#### Scenario: [camera.initial#framed] Whole table framed
- **GIVEN** a new game in a 3D view 1280 × 720 px
- **WHEN** the app loads
- **THEN** the camera has focus (0, 0), yaw 0° and pitch 20°
- **AND** all four table corners project inside the 3D view
- **AND** the projected table spans at least 85% of the view's width or of its height

### Requirement: [camera.reset] The view can be reset
Pressing Home, or clicking the toolbar's "Reset view" button, SHALL return the camera to the
initial overview.

#### Scenario: [camera.reset#home] Home key
- **GIVEN** the camera was panned, orbited and zoomed away from the initial overview
- **WHEN** Home is pressed
- **THEN** focus, distance, yaw and pitch equal their initial values within 0.001

#### Scenario: [camera.reset#button] Reset button
- **GIVEN** the camera was panned, orbited and zoomed away from the initial overview
- **WHEN** the "Reset view" button is clicked
- **THEN** focus, distance, yaw and pitch equal their initial values within 0.001

### Requirement: [camera.key-pan] Keys pan the view
While held, W or Up SHALL move the focus forward (toward the yaw direction), S or Down back,
A or Left to the left and D or Right to the right, at a speed in mm/s equal to the current
distance. Two directions held together move diagonally at that same speed.

#### Scenario: [camera.key-pan#forward] W moves forward
- **GIVEN** focus (0, 0), distance 1000 mm, yaw 0°
- **WHEN** W is held for 0.5 s
- **THEN** the focus is at (0, 500) within 5%

#### Scenario: [camera.key-pan#yaw] Forward follows the yaw
- **GIVEN** focus (0, 0), distance 1000 mm, yaw 90°
- **WHEN** Up is held for 0.5 s
- **THEN** the focus is at (500, 0) within 5%

#### Scenario: [camera.key-pan#left] Left arrow moves left
- **GIVEN** focus (0, 0), distance 400 mm, yaw 0°
- **WHEN** Left is held for 0.5 s
- **THEN** the focus is at (−200, 0) within 5%

#### Scenario: [camera.key-pan#diagonal] Diagonal keeps the speed
- **GIVEN** focus (0, 0), distance 1000 mm, yaw 0°
- **WHEN** W and D are held together for 0.5 s
- **THEN** the focus is at (353.6, 353.6) within 5%

#### Scenario: [camera.key-pan#menu-open] Keys don't pan while a menu is open
- **GIVEN** the theme menu is open
- **WHEN** Down is held for 0.5 s
- **THEN** the camera focus is unchanged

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

### Requirement: [camera.orbit] Right-dragging orbits the view
Dragging with the right button, or with the left button while Ctrl is held (for one-button Mac
mice), on any operating system, SHALL change yaw by 0.3° per px moved right (wrapping into
[0°, 360°)) and pitch by 0.3° per px moved up, with pitch clamped to [0°, 80°]. Focus and
distance stay the same, and no context menu appears.

#### Scenario: [camera.orbit#yaw] Drag right
- **GIVEN** yaw 0°, pitch 20°
- **WHEN** the right button is dragged 100 px right
- **THEN** yaw is 30° and pitch is 20°, and focus and distance are unchanged

#### Scenario: [camera.orbit#wrap] Drag left past north
- **GIVEN** yaw 10°
- **WHEN** the right button is dragged 100 px left
- **THEN** yaw is 340°

#### Scenario: [camera.orbit#pitch] Drag up tilts toward the horizon
- **GIVEN** pitch 20°
- **WHEN** the right button is dragged 50 px up
- **THEN** pitch is 35°

#### Scenario: [camera.orbit#pitch-clamp] Pitch limits
- **GIVEN** pitch 20°
- **WHEN** the right button is dragged 300 px up, and then 600 px down
- **THEN** pitch is 80° after the first drag and 0° after the second

#### Scenario: [camera.orbit#no-menu] No context menu
- **WHEN** the right button is pressed and released over the 3D view
- **THEN** the browser's context menu does not open

#### Scenario: [camera.orbit#on-stand] Right-drag on a stand orbits
- **GIVEN** a new game
- **WHEN** the right button is dragged 100 px right starting over the stand
- **THEN** yaw changes by 30° and no command is applied

#### Scenario: [camera.orbit#ctrl-left] Ctrl + left-drag orbits
- **GIVEN** yaw 0°
- **WHEN** the left button is dragged 100 px right with Ctrl held, starting over empty table
- **THEN** yaw is 30° and no context menu opens

#### Scenario: [camera.orbit#ctrl-left-on-stand] Ctrl + left-drag on a stand orbits
- **GIVEN** a new game
- **WHEN** the left button is dragged 100 px right with Ctrl held, starting over the stand
- **THEN** yaw changes by 30°, the stand does not move and no command is applied

### Requirement: [camera.zoom] The wheel zooms toward the pointer
Each wheel event SHALL scale the distance by 1.15^(d / 100), where d is the event's deltaY in
pixels (`camera.wheel-units`), clamped to
[100 mm, 2743.5 mm] (1.5 × the table's long side). The table point under the pointer stays
under the pointer; if the pointer is not over the table plane, the zoom is about the focus.
The page never scrolls.

#### Scenario: [camera.zoom#in] Zoom in at the centre
- **GIVEN** focus (0, 0), distance 1000 mm, the pointer at the centre of the 3D view
- **WHEN** the wheel scrolls with deltaY −100
- **THEN** the distance is 869.6 mm within 0.1 mm and the focus is (0, 0) within 1 mm

#### Scenario: [camera.zoom#out] Zoom out
- **GIVEN** distance 1000 mm, the pointer at the centre of the 3D view
- **WHEN** the wheel scrolls with deltaY +100
- **THEN** the distance is 1150 mm within 0.1 mm

#### Scenario: [camera.zoom#limits] Zoom limits
- **GIVEN** distance 110 mm
- **WHEN** the wheel scrolls with deltaY −100, and then from distance 2700 mm with deltaY +100
- **THEN** the distance is 100 mm after the first and 2743.5 mm after the second

#### Scenario: [camera.zoom#toward-cursor] Zoom toward the pointer
- **GIVEN** the initial overview and the pointer over table point (400, 200)
- **WHEN** the wheel scrolls with deltaY −100
- **THEN** the table point under the pointer is (400, 200) within 1 mm
- **AND** the focus has moved toward (400, 200)

#### Scenario: [camera.zoom#off-table] Pointer above the horizon
- **GIVEN** pitch 80°, focus (0, 0), and the pointer over a part of the 3D view that shows no
  table plane
- **WHEN** the wheel scrolls with deltaY −100
- **THEN** the focus stays at (0, 0) and the distance shrinks by a factor of 1.15

### Requirement: [camera.wheel-units] Wheels zoom alike on every OS and mouse
Wheel input SHALL be converted to pixels before zooming: deltaY in lines counts 40 px per line,
and deltaY in pages counts the 3D view's height per page. Many small events (Magic Mouse swipes,
including momentum) SHALL zoom exactly as far as one event with their summed deltaY (notched
mice). deltaX is ignored. The reported sign is kept, respecting the OS scroll direction.

#### Scenario: [camera.wheel-units#lines] Line-based wheel
- **GIVEN** distance 1000 mm, the pointer at the centre of the 3D view
- **WHEN** the wheel scrolls with deltaY −3 in line mode
- **THEN** the distance is 845.6 mm within 0.1 mm

#### Scenario: [camera.wheel-units#smooth] Many small events equal one big one
- **GIVEN** distance 1000 mm, the pointer at the centre of the 3D view
- **WHEN** the wheel sends ten events of deltaY −10 in pixel mode
- **THEN** the distance is 869.6 mm within 0.1 mm

#### Scenario: [camera.wheel-units#momentum] Magic Mouse swipe with momentum
- **GIVEN** distance 1000 mm, the pointer at the centre of the 3D view
- **WHEN** a swipe sends pixel-mode events with deltaY −40, −30, −20 and −10
- **THEN** the distance is 869.6 mm within 0.1 mm

#### Scenario: [camera.wheel-units#horizontal] Horizontal swipe does nothing
- **GIVEN** focus (0, 0), distance 1000 mm, yaw 0°
- **WHEN** the wheel sends events with deltaX 200 and deltaY 0
- **THEN** focus, distance, yaw and pitch are unchanged and the page does not scroll

### Requirement: [camera.key-layout] Movement keys follow physical position
The W, A, S and D pan keys SHALL be the keys in those physical positions on a US layout,
whatever character the keyboard layout gives them, so they form the same cluster on QWERTY,
AZERTY, QWERTZ and Mac or Windows keyboards. Home and the arrow keys are recognised by key
name.

#### Scenario: [camera.key-layout#azerty] AZERTY keyboard
- **GIVEN** an AZERTY layout, focus (0, 0), distance 1000 mm, yaw 0°
- **WHEN** the key in the physical W position (labelled Z) is held for 0.5 s
- **THEN** the focus is at (0, 500) within 5%

#### Scenario: [camera.key-layout#character-ignored] Character alone does not pan
- **GIVEN** an AZERTY layout, focus (0, 0)
- **WHEN** the key that types "w" (in the physical Z position) is held for 0.5 s
- **THEN** the focus is unchanged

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
