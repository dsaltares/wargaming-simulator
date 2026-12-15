# table-view Specification

## Purpose

The table view draws the game state in 3D (the table and the stands on it) and lets the player
move stands with the pointer, turning finished gestures into commands.

## Requirements

### Requirement: [table.render] The table and its stands are drawn from the game state
The 3D view SHALL fill the browser window below the toolbar and draw the table as a flat surface
of the state's width and depth with its top at height 0, and each stand as its footprint
(`state.footprint`), 3 mm tall, standing on the table at its state position and facing. A
front marker in a different colour shows each stand's front: on a rect base, its front edge; on
a round or oval base, the quarter of its rim centred on the front.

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

#### Scenario: [table.render#shapes] Round, oval and turned bases
- **GIVEN** the app is showing a game with three stands: a round base 32 mm across at
  (100, 0); an oval base 35 mm wide and 60 mm deep at (-200, 0) facing 900; and a rect base
  40 mm wide and 20 mm deep at (0, 300) facing 900
- **WHEN** the next frame is rendered
- **THEN** the stands' bounding boxes in plan span, within 0.1 mm, x 84 to 116 and y -16 to 16;
  x -230 to -170 and y -17.5 to 17.5; and x -10 to 10 and y 280 to 320; each 3 mm tall and
  resting on the table
- **AND** the round stand's front marker lies north of its centre, and the other two stands'
  markers lie east of their centres

#### Scenario: [table.render#follows-rotation] View follows a turn
- **GIVEN** the app is showing a new game
- **WHEN** a `stand.rotate` command turning the stand to facing 900 is applied to the app's
  game state
- **THEN** by the next rendered frame the stand's front marker lies on its east edge

### Requirement: [table.webgl-missing] Missing 3D support is explained
When the browser cannot create a WebGL 2 context, the app SHALL show only the message "This
app needs WebGL 2, which your browser or device doesn't provide." in the current theme, with
no toolbar and no 3D view.

#### Scenario: [table.webgl-missing#message] No WebGL 2
- **GIVEN** a browser where creating a WebGL 2 context returns nothing
- **WHEN** the app loads
- **THEN** the message "This app needs WebGL 2, which your browser or device doesn't provide."
  is visible and no 3D canvas is shown
- **AND** no toolbar is shown: there is no "Add stand", "Delete", "Reset view" or "Theme"
  button

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure mode, pressing the left mouse button on a stand and moving the pointer SHALL
drag the selection. If the stand was not selected, it first becomes the only selected stand, or,
with Shift held, is added to the selection. The selection slides as a group so the table point
grabbed stays under the pointer. Releasing applies exactly one command: `stand.move` with the
final position, rounded to whole mm, if one stand is selected, else `stands.move` with every
selected stand.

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

#### Scenario: [drag.move#selects] Dragging an unselected stand selects only it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** only `A` is selected
- **AND** exactly one `stand.move` command for `A` is applied, `A` is centred at (100, 100)
  within 2 mm, and `B` is still at (-200, 0)

#### Scenario: [drag.move#group] Dragging the selection moves it as one group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** exactly one `stands.move` command naming `A` and `B` is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm, and both stay
  selected

#### Scenario: [drag.move#shift-adds] Shift-dragging an unselected stand adds it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (100, 100)
- **THEN** `A` and `B` are selected, and one `stands.move` command naming both is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm

### Requirement: [drag.clamp] A dragged stand stays on the table
While dragging, the selection SHALL be drawn where the move command would place it: on the
table at each stand's facing, and never ending over an unselected stand (`drag.contact`). So it stops at the table edge while the pointer keeps going.

#### Scenario: [drag.clamp#east] Dragging past the east edge
- **GIVEN** a drag of the stand in progress from its centre
- **WHEN** the pointer moves to the screen point over table plane point (950, 0), beyond the
  table, and the button is released
- **THEN** during the drag the stand is drawn centred at (902, 0) within 2 mm
- **AND** after release the stand is centred in the game state at (902, 0) within 2 mm

#### Scenario: [drag.clamp#group] A group stops together at the edge
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (100, 0), both selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table plane point
  (950, 0) and released
- **THEN** during the drag `A` is drawn at (802, 0) and `B` at (902, 0), each within 2 mm
- **AND** after release the game state has them at those positions within 2 mm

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
Outside measure mode, the pointer cursor SHALL be `grab` while over a stand and no drag is in
progress, `grabbing` during a drag, and the default cursor elsewhere.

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

### Requirement: [drag.contact] A dragged stand passes over stands but never ends on one
While dragging, the selection SHALL be drawn where the move command from the drag's start to
the pointer's target would leave it: at the target if that is free, even past other stands;
otherwise at the free point on that line closest to the target, short of the stand there.

#### Scenario: [drag.contact#rest] Short of the stand under the pointer
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0)
  and released there
- **THEN** while the button is held, `A` is drawn centred at (75, 0) within 1 mm, not
  overlapping `B`
- **AND** after release, one `stand.move` command is applied and the game state has `A`
  centred at (75, 0) within 1 mm, not overlapping `B`

#### Scenario: [drag.contact#jump] Lifted over a stand to free table
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0),
  then on to the one over (200, 0), and released
- **THEN** `A` is drawn at (75, 0) within 1 mm while the pointer is over (100, 0), then at
  (200, 0) within 2 mm
- **AND** after release the game state has `A` centred at (200, 0) within 2 mm

#### Scenario: [drag.contact#through] Over one stand, short of the next
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and round
  stands 25 mm across, `B` at (100, 0) and `C` at (200, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (200, 0)
  and released
- **THEN** while the button is held `A` is drawn centred at (175, 0) within 1 mm
- **AND** after release the game state has `A` centred at (175, 0) within 1 mm, not
  overlapping `C`

### Requirement: [select.click] Clicking selects one stand
Outside measure mode, a left click (press and release without moving, Ctrl not held) on a stand
SHALL make it the only selected stand. A click on empty table, or Escape with no drag, turn,
menu or dialog in progress, SHALL clear it. A left-drag starting on empty table leaves it
unchanged. The selection is view state: changing it applies no command.

#### Scenario: [select.click#select] Click a stand
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is clicked
- **THEN** only `A` is selected and no command has been applied

#### Scenario: [select.click#empty] Click empty table
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the table at (-500, 300) is clicked
- **THEN** no stand is selected

#### Scenario: [select.click#empty-drag] Dragging empty table keeps the selection
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** the stand is still selected and no command has been applied

#### Scenario: [select.click#escape] Escape clears
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** Escape is pressed
- **THEN** no stand is selected

#### Scenario: [select.click#ctrl] Ctrl+click does not select
- **GIVEN** a new game in the default view with nothing selected
- **WHEN** the stand is clicked with Ctrl held
- **THEN** no stand is selected

### Requirement: [select.toggle] Shift+click adds and removes
Outside measure mode, a left click on a stand with Shift held SHALL add it to the selection if
it is not selected, and remove it if it is. A Shift+click on empty table SHALL leave the
selection unchanged.

#### Scenario: [select.toggle#add-remove] Build and trim a selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at
  (-200, 0) and `C` at (200, 0), and nothing selected
- **WHEN** `A` is clicked, then `B` and `C` are Shift+clicked, then `A` is Shift+clicked
- **THEN** after each click the selection is {`A`}, {`A`, `B`}, {`A`, `B`, `C`}, {`B`, `C`}

#### Scenario: [select.toggle#empty] Shift+click on empty table
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the table at (-500, 300) is clicked with Shift held
- **THEN** the stand is still selected

### Requirement: [select.highlight] Selected stands are highlighted
Each selected stand SHALL be drawn with a highlight outlining its base, and no unselected stand
has one. A stand that leaves the game state also leaves the selection.

#### Scenario: [select.highlight#drawn] Highlight follows the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
- **WHEN** `A` is clicked, then `B` is Shift+clicked, then the table at (-500, 300) is clicked
- **THEN** after the first click only `A` has a highlight, after the second both do, and after
  the third neither does

#### Scenario: [select.highlight#removed] Removed stands leave the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both selected
- **WHEN** a `stands.remove` command for `A` is applied to the app's game state
- **THEN** the selection is {`B`}

### Requirement: [rotate.handle] A selected stand shows a rotate handle
When exactly one stand is selected, no drag is in progress and measure mode is off, a rotate
handle SHALL be drawn on the table in front of it: on the line from its centre along its facing,
15 mm beyond its front (half its depth, or half its diameter, plus 15 mm). Otherwise no handle
is drawn.

#### Scenario: [rotate.handle#north] Handle of a stand facing north
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (0, 27.5) within 0.5 mm

#### Scenario: [rotate.handle#turned] Handle of a turned oval
- **GIVEN** the default view of a game with one stand, an oval base 35 mm wide and 60 mm deep
  at (100, 0) facing 900
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (145, 0) within 0.5 mm

#### Scenario: [rotate.handle#hidden] No handle for none or several
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
- **WHEN** nothing is selected, and then both stands are selected
- **THEN** no rotate handle is drawn in either case

### Requirement: [rotate.drag] Dragging the handle turns the stand
Left-dragging the handle SHALL turn the stand about its centre to face the pointer's table
point, to the nearest 0.1°, or 15° with Shift held, drawn as `stand.rotate` would leave it.
Releasing applies exactly one `stand.rotate` with the drawn facing; a release with no change, or
Escape, applies none and Escape restores the facing. The cursor is `grab` over the handle and
`grabbing` while turning.

#### Scenario: [rotate.drag#east] Turn to face east
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the handle is left-dragged to the screen point over table point (100, 0) and released
- **THEN** exactly one `stand.rotate` command is applied and the stand faces 900 in the game
  state

#### Scenario: [rotate.drag#precision] Tenths of a degree, or 15° with Shift
- **GIVEN** a new game in the default view with its stand selected, and its handle being
  dragged
- **WHEN** the pointer is over table point (100, 30) (a bearing of 73.30°), first without and
  then with Shift held
- **THEN** the stand is drawn facing 733, and then 750
- **AND** the game state's facing is still 0 and no command has been applied

#### Scenario: [rotate.drag#escape] Escape cancels a turn
- **GIVEN** a new game in the default view with its stand selected, and its handle dragged so
  the stand is drawn facing 900
- **WHEN** Escape is pressed, then the button is released
- **THEN** the stand is drawn facing 0, the game state's facing is 0, no command has been
  applied, and the stand is still selected

#### Scenario: [rotate.drag#cursor] Cursor over and on the handle
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the pointer moves over the handle, presses the left button and moves, then releases
  over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

#### Scenario: [rotate.drag#edge] A turn stops at the table edge
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (902, 0) facing 0,
  selected
- **WHEN** its handle is left-dragged to the screen point over table point (912, 10) (a
  bearing of 45° from the stand's centre) and released
- **THEN** the stand is drawn facing 23 before release, and faces 23 in the game state after

### Requirement: [rotate.keys] Q and E turn the selected stand
With exactly one stand selected and no drag or turn in progress, the keys in the physical Q and
E positions SHALL apply one `stand.rotate` turning it 15° counter-clockwise (Q) or clockwise
(E), or 1° with Shift held, per press or key repeat. They do nothing otherwise, while a menu or
dialog is open, or while measure mode is on.

#### Scenario: [rotate.keys#steps] Q, E and Shift
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** E is pressed, then Q twice, then Shift+E
- **THEN** after each press one `stand.rotate` has been applied and the stand faces 150, 0,
  3450 and 3460 in turn

#### Scenario: [rotate.keys#several] Nothing with several selected
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both selected
- **WHEN** E is pressed
- **THEN** no command is applied

#### Scenario: [rotate.keys#azerty] Physical position on AZERTY
- **GIVEN** an AZERTY layout and a new game in the default view with its stand selected
- **WHEN** the key in the physical Q position (labelled A) is pressed
- **THEN** the stand faces 3450
