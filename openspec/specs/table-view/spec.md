# table-view Specification

## Purpose

The table view draws the game state in 3D (the table and the stands on it) and lets the player
move stands with the pointer, turning finished gestures into commands.

## Requirements

### Requirement: [table.render] The table and its stands are drawn from the game state
The 3D view SHALL fill the browser window below the toolbar and draw the table as a flat surface
of the state's width and depth with its top at height 0, and each stand as its footprint
(`state.footprint`), 3 mm tall, standing on the ground at its state position and facing
(`ground.stands`). A front marker in a different colour shows each stand's front: on a rect
base, its front edge; on a round or oval base, the quarter of its rim centred on the front.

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
- **AND** no toolbar is shown: there is no "Add unit", "Delete", "Reset view" or "Theme" button

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure and terrain modes, pressing the left mouse button on a stand without Alt and
moving the pointer SHALL drag the selected units (with Alt, see `drag.alt`). If the stand's unit
was not selected, it first becomes the only selected unit or, with Shift held, is added to them.
The units slide as one group so the table point grabbed stays under the pointer. Releasing
applies exactly one `units.move` naming every selected unit, leaving them
where they are drawn (`snap.release`).

#### Scenario: [drag.move#centre] Drag from the centre
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over the stand's centre, the pointer moves to the screen
  point over table point (300, 0) and the button is released
- **THEN** exactly one `units.move` command naming the game's unit is applied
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
- **THEN** exactly one `units.move` command is applied and the stand is centred in the game
  state at (150, 50) within 2 mm

#### Scenario: [drag.move#selects] Dragging an unselected stand selects only it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** only `A`'s unit is selected
- **AND** exactly one `units.move` command naming `A`'s unit is applied, `A` is centred at
  (100, 100) within 2 mm, and `B` is still at (-200, 0)

#### Scenario: [drag.move#group] Dragging the selection moves it as one group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both units selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** exactly one `units.move` command naming both units is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm, and both units
  stay selected

#### Scenario: [drag.move#shift-adds] Shift-dragging an unselected stand adds it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (0, 100)
- **THEN** both units are selected, and one `units.move` command naming both is applied
- **AND** `A` is centred at (0, 100) and `B` at (-200, 100), each within 2 mm

#### Scenario: [drag.move#regiment] Dragging any stand moves the whole regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is left-dragged from its centre to the screen point over table point
  (125, -25) and released
- **THEN** one `units.move` is applied and `S1` is at (100, 0) and `S7` at (100, -50), each
  within 2 mm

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
Outside measure and terrain modes, the pointer cursor SHALL be `grab` while over a stand or a loose
token and no drag is in progress, `grabbing` during a drag of stands or loose tokens, and the default cursor elsewhere and
throughout a box drag (`select.box`).

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`

#### Scenario: [drag.cursor#loose] Cursor over a loose token
- **GIVEN** the default view of a new game with a loose token at (200, 0)
- **WHEN** the pointer moves over the token, then presses the left button and moves, then
  releases over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

### Requirement: [drag.empty-table] Left-dragging empty table moves nothing
A left-button drag that starts on the table outside every stand and loose token SHALL neither move the camera
nor apply any command. It selects as `select.box` says.

#### Scenario: [drag.empty-table#noop] Drag on empty table
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** no command is applied and the camera's focus, distance, yaw and pitch are unchanged

### Requirement: [drag.contact] A dragged stand passes over stands but never ends on one
While dragging, the selection SHALL be drawn where the move command from the drag's start to
the pointer's target would leave it: at the target if that is free, even past other stands;
otherwise at the free point on that line closest to the target, short of the stand there. From there, the drop may snap into contact (`snap.contact`).

#### Scenario: [drag.contact#rest] Short of the stand under the pointer
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0)
  and released there
- **THEN** while the button is held, `A` is drawn centred at (75, 0) within 1 mm, not
  overlapping `B`
- **AND** after release, one `units.move` command is applied and the game state has `A`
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
The selection SHALL be units, stands or loose tokens (`loose.select`), never mixed. Outside
measure and terrain modes, a left click (press and release without moving, Ctrl not held) on a
stand SHALL make its unit the only selected unit, or, with Alt held, the stand the only
selected stand. A click on empty table, or Escape with no drag, turn, menu or dialog in
progress, SHALL clear the selection. A left-drag starting on empty table selects as
`select.box` says. Selecting applies no command.

#### Scenario: [select.click#select] Click a stand
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is clicked
- **THEN** only `A`'s unit is selected and no command has been applied

#### Scenario: [select.click#empty] Click empty table
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the table at (-500, 300) is clicked
- **THEN** nothing is selected

#### Scenario: [select.click#empty-drag] Dragging empty table keeps the selection
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the left button is pressed with Shift held over table point (-500, 300), dragged
  200 px right and released
- **THEN** the unit is still selected and no command has been applied

#### Scenario: [select.click#escape] Escape clears
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** Escape is pressed
- **THEN** nothing is selected

#### Scenario: [select.click#ctrl] Ctrl+click does not select
- **GIVEN** a new game in the default view with nothing selected
- **WHEN** the stand is clicked with Ctrl held
- **THEN** nothing is selected

#### Scenario: [select.click#unit] Clicking one stand selects its whole unit
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** the selection is the regiment's unit

#### Scenario: [select.click#alt] Alt+click selects one stand
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  unit selected
- **WHEN** `S5` is clicked with Alt held
- **THEN** the selection is the stand `S5` alone

### Requirement: [select.toggle] Shift+click adds and removes
Outside measure and terrain modes, a left click on a stand with Shift held SHALL add its unit to
the selected units if it is not selected, and remove it if it is. With Alt and Shift held, it
SHALL do the same with the stand in the selected stands. Adding a unit replaces a stand
selection, and adding a stand replaces a unit selection. A Shift+click on empty table SHALL
leave the selection unchanged.

#### Scenario: [select.toggle#add-remove] Build and trim a selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at
  (-200, 0) and `C` at (200, 0), and nothing selected
- **WHEN** `A` is clicked, then `B` and `C` are Shift+clicked, then `A` is Shift+clicked
- **THEN** after each click the selected units are those of {`A`}, {`A`, `B`},
  {`A`, `B`, `C`}, {`B`, `C`}

#### Scenario: [select.toggle#empty] Shift+click on empty table
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the table at (-500, 300) is clicked with Shift held
- **THEN** the unit is still selected

#### Scenario: [select.toggle#stands] Alt+Shift+click builds a stand selection
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  unit selected
- **WHEN** `S1` is clicked with Alt and Shift held, then `S2` likewise, then `S1` likewise
- **THEN** the selection is the stands {`S1`}, then {`S1`, `S2`}, then {`S2`}

### Requirement: [select.highlight] Selected stands are highlighted
Every stand of every selected unit, and every selected stand, SHALL be drawn with a highlight
outlining its base, and no other stand has one, except while a box is dragged
(`select.box-preview`). A unit or stand that leaves the game state also leaves the selection.

#### Scenario: [select.highlight#drawn] Highlight follows the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
- **WHEN** `A` is clicked, then `B` is Shift+clicked, then the table at (-500, 300) is clicked
- **THEN** after the first click only `A` has a highlight, after the second both do, and after
  the third neither does

#### Scenario: [select.highlight#removed-unit] Removed units leave the selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both units selected
- **WHEN** a `units.remove` command for `A`'s unit is applied to the app's game state
- **THEN** the selection is `B`'s unit

#### Scenario: [select.highlight#unit] A selected unit highlights all its stands
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked, and then `S5` is clicked with Alt held
- **THEN** all seven stands have a highlight after the first click, and only `S5` after the
  second

#### Scenario: [select.highlight#removed] Removed stands leave the selection
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  stands `S1` and `S2` selected
- **WHEN** a `stands.remove` command for `S2` is applied to the app's game state
- **THEN** the selection is the stand `S1`

### Requirement: [rotate.handle] A selected stand shows a rotate handle
With no drag, turn or wheel in progress and measure and terrain modes off, a rotate handle SHALL
be drawn when exactly one unit is selected, or exactly one stand not held in close
order. For a unit, it is behind the unit on the line from its centre (`state.unit-centre`)
against its facing, 15 mm beyond the farthest point of its footprints that way. For a stand, it
is on the line from its centre against its facing, 15 mm beyond its rear. Otherwise only
`rotate.block-handle` draws one.

#### Scenario: [rotate.handle#north] Handle of a stand facing north
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (0, -27.5) within 0.5 mm

#### Scenario: [rotate.handle#turned] Handle of a turned oval
- **GIVEN** the default view of a game with one stand, an oval base 35 mm wide and 60 mm deep
  at (100, 0) facing 900
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (55, 0) within 0.5 mm

#### Scenario: [rotate.handle#hidden] No handle for none or several
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) facing 0 and
  `B` at (-200, 0) facing 900, in two units
- **WHEN** nothing is selected, and then both units are selected
- **THEN** no rotate handle is drawn in either case

#### Scenario: [rotate.handle#regiment] Handle of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** a rotate handle is drawn centred at (25, -77.5) within 0.5 mm

#### Scenario: [rotate.handle#skirmish] Handle of a skirmish unit
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands at (0, 0) and
  (100, 0), both facing 0
- **WHEN** one of its stands is clicked
- **THEN** a rotate handle is drawn centred at (50, -27.5) within 0.5 mm

#### Scenario: [rotate.handle#regiment-stand] No handle for one stand of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked with Alt held
- **THEN** no rotate handle is drawn

### Requirement: [rotate.drag] Dragging the handle turns the stand
Left-dragging the handle SHALL turn the selected unit or stand about its centre to face away
from the pointer's table point (the handle stays under it), to the nearest 0.1°, or 15° with
Shift held. It is drawn as `unit.rotate` or `stand.rotate` would
leave it. Releasing applies exactly one of those commands with the drawn facing; a release with
no change, or Escape, applies none, and Escape restores the facing. The cursor is `grab` over
the handle and `grabbing` while turning.

#### Scenario: [rotate.drag#east] Turn to face east
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the handle is left-dragged to the screen point over table point (-100, 0) and
  released
- **THEN** exactly one `unit.rotate` command is applied and the stand faces 900 in the game
  state

#### Scenario: [rotate.drag#precision] Tenths of a degree, or 15° with Shift
- **GIVEN** a new game in the default view with its unit selected, and its handle being
  dragged
- **WHEN** the pointer is over table point (-100, -30) (the stand's centre is at a bearing of
  73.30° from it), first without and then with Shift held
- **THEN** the stand is drawn facing 733, and then 750
- **AND** the game state's facing is still 0 and no command has been applied

#### Scenario: [rotate.drag#escape] Escape cancels a turn
- **GIVEN** a new game in the default view with its unit selected, and its handle dragged so
  the stand is drawn facing 900
- **WHEN** Escape is pressed, then the button is released
- **THEN** the stand is drawn facing 0, the game state's facing is 0, no command has been
  applied, and the unit is still selected

#### Scenario: [rotate.drag#cursor] Cursor over and on the handle
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the pointer moves over the handle, presses the left button and moves, then releases
  over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

#### Scenario: [rotate.drag#edge] A turn stops at the table edge
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (902, 0) facing 0,
  its unit selected
- **WHEN** its handle is left-dragged to the screen point over table point (892, -10) (the
  stand's centre is at a bearing of 45° from it) and released
- **THEN** the stand is drawn facing 23 before release, and faces 23 in the game state after

#### Scenario: [rotate.drag#regiment] A rank turns about its centre
- **GIVEN** the default view of the rank of `state.rotate-unit#regiment`, selected
- **WHEN** its handle is left-dragged to the screen point over table point (-75, 0) and
  released
- **THEN** exactly one `unit.rotate` is applied, and `A`, `B` and `C` are at (25, 25), (25, 0)
  and (25, -25), each facing 900

#### Scenario: [rotate.drag#stand] Turning one skirmish stand
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  and `B` at (50, 0), with the stand `A` selected
- **WHEN** `A`'s handle is left-dragged to the screen point over table point (0, 100) and
  released
- **THEN** exactly one `stand.rotate` for `A` is applied; `A` faces 1800 and `B` still faces 0

### Requirement: [rotate.keys] Q and E turn the selected stand
With no drag or turn in progress, the keys in the physical Q and E positions SHALL turn 15°
counter-clockwise (Q) or clockwise (E), or 1° with Shift held, per press or key repeat: one
`unit.rotate` when exactly one unit is selected, or one `stand.rotate` when exactly one stand
that is in a skirmish unit or alone in its unit is selected. Otherwise, apart from
`rotate.block-keys`, and while a menu or dialog is open or measure or terrain mode is on, they
do nothing.

#### Scenario: [rotate.keys#steps] Q, E and Shift
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** E is pressed, then Q twice, then Shift+E
- **THEN** after each press one `unit.rotate` has been applied and the stand faces 150, 0,
  3450 and 3460 in turn

#### Scenario: [rotate.keys#several] Nothing with several selected
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) facing 0 and
  `B` at (-200, 0) facing 900, in two units, both selected
- **WHEN** E is pressed
- **THEN** no command is applied

#### Scenario: [rotate.keys#azerty] Physical position on AZERTY
- **GIVEN** an AZERTY layout and a new game in the default view with its unit selected
- **WHEN** the key in the physical Q position (labelled A) is pressed
- **THEN** the stand faces 3450

#### Scenario: [rotate.keys#regiment] E turns a whole regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** E is pressed
- **THEN** one `unit.rotate` is applied and all seven stands face 150

#### Scenario: [rotate.keys#regiment-stand] Nothing for one stand of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  stand `S5` selected
- **WHEN** E is pressed
- **THEN** no command is applied

### Requirement: [drag.alt] Alt-dragging moves single stands
With Alt held, left-dragging a stand SHALL drag the selected stands: if the stand was not
selected, it first becomes the only selected stand or, with Shift held, is added to them. If
any selected stand is held in close order (`state.close-order`), no stand moves: one such stand
alone may swap places (`drag.swap`), and otherwise no command is applied. Else releasing
applies exactly one command: `stand.move` with the final position for one stand, else
`stands.move` with every selected stand.

#### Scenario: [drag.alt#stand] Alt-dragging moves one skirmish stand
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  and `B` at (50, 0), with the unit selected
- **WHEN** `A` is left-dragged with Alt held from its centre to the screen point over table
  point (0, 100) and released
- **THEN** exactly one `stand.move` command for `A` is applied, `A` is at (0, 100) within 2 mm
  and `B` is still at (50, 0)
- **AND** the selection is the stand `A`

#### Scenario: [drag.alt#close-order] Alt-dragging a regiment's stand moves nothing
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is left-dragged with Alt held from its centre to the screen point over table
  point (300, 0) and released
- **THEN** no command is applied, `S5` is drawn in its slot after release, and the selection is
  the stand `S5`

#### Scenario: [drag.alt#close-order-several] Several regiment stands don't swap
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  stands `S1` and `S2` selected
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over the
  centre of `S5` and released
- **THEN** no stand is drawn away from its slot during the drag, no stand has a swap-target
  outline, and no command is applied

### Requirement: [drag.swap] Alt-dragging a regiment's stand onto another swaps them
When the only stand being Alt-dragged (`drag.alt`) is held in close order, it SHALL be drawn
under the pointer, keeping the grabbed point, and any other stand of its unit under the pointer
is drawn with a swap-target outline. Releasing over such a stand applies exactly one
`unit.swap` of the two (`state.swap`). Releasing anywhere else, or Escape, applies no command
and the stand is drawn in its slot again. The selection stays the dragged stand.

#### Scenario: [drag.swap#swap] Swap two stands of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over table
  point (25, -25) (the centre of `S5`)
- **THEN** before release `S1` is drawn at (25, -25) within 2 mm and `S5` has a swap-target
  outline, and no other stand has one
- **AND** after release exactly one `unit.swap` of `S1` and `S5` is applied, `S1` is at
  (25, -25), `S5` at (0, 0), no stand has a swap-target outline, and the selection is the stand
  `S1`

#### Scenario: [drag.swap#escape] Escape cancels a swap
- **GIVEN** the drag of `drag.swap#swap` before release
- **WHEN** Escape is pressed, then the button is released
- **THEN** no command is applied, `S1` is drawn at (0, 0) and no stand has a swap-target
  outline

#### Scenario: [drag.swap#other-unit] Dropping on another unit's stand
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` and a
  one-stand unit whose 25 × 25 mm rect stand `B` is at (200, 0)
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over (200, 0)
  and released
- **THEN** `B` has no swap-target outline during the drag, and no command is applied

### Requirement: [drag.ghost] A ghost marks where the dragged stands started
Once the pointer has moved during a drag that moves stands (`drag.move`, `drag.alt`), each
dragged stand SHALL also be drawn as a faint ghost: its footprint at its start position and
facing. The pointer never picks a ghost, and ghosts never block a move. A swap drag
(`drag.swap`), a drag that may not move any stand, and a press without movement show no ghost.
Ghosts disappear on release and on Escape.

#### Scenario: [drag.ghost#shown] A ghost at the start
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (150, 50) and the button is still held
- **THEN** a ghost 25 × 25 mm in plan is drawn centred at (0, 0) within 0.5 mm, facing 0
- **AND** the stand is drawn centred at (150, 50) within 2 mm, and no command has been applied

#### Scenario: [drag.ghost#group] One ghost per dragged stand
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), each facing 0, both units selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
  and the button is still held
- **THEN** exactly two ghosts are drawn, centred at (0, 0) and (-200, 0) within 0.5 mm
- **AND** exactly one move line is drawn (`drag.distance`), from (0, 0) to (100, 100), each end
  within 2 mm

#### Scenario: [drag.ghost#alt] Alt-dragging one skirmish stand
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  and `B` at (50, 0)
- **WHEN** `A` is left-dragged with Alt held from its centre to the screen point over table
  point (0, 100) and the button is still held
- **THEN** exactly one ghost is drawn, round and 25 mm across, centred at (0, 0) within 0.5 mm

#### Scenario: [drag.ghost#ends] Release and Escape remove the ghosts
- **GIVEN** the drag of `drag.ghost#shown`, and separately the same drag again
- **WHEN** the button is released the first time, and Escape is pressed the second time
- **THEN** each time no ghost, move line or move label is shown afterwards

#### Scenario: [drag.ghost#none] No ghost without a move
- **GIVEN** a new game and the default view; separately the drag of `drag.swap#swap` before
  release; and separately the drag of `drag.alt#close-order-several` before release
- **WHEN** the stand is pressed and released without the pointer moving, and in the other two
  cases the pointer is still held over its last point
- **THEN** in every case no ghost, move line or move label is shown at any point

### Requirement: [drag.distance] The distance moved is shown while dragging
While ghosts are shown (`drag.ghost`), a move line SHALL be drawn on the table from the grabbed
stand's ghost centre to its drawn centre, and a move label next to the grabbed stand, anchored
at its drawn centre, SHALL read the line's length in the chosen units (`measure.format`). The
length is how far the move command would move the grabbed stand's centre, so a move stopped short by the table edge or
by another stand reads short.

#### Scenario: [drag.distance#label] Distance in inches
- **GIVEN** a new game in the close view (focus (0, 0), distance 500 mm, yaw 0°, pitch 0°),
  units Inches
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (60, 80) and the button is still held
- **THEN** the move line runs from (0, 0) to (60, 80), each end within 1 mm
- **AND** the move label reads `3.9"` and is anchored at (60, 80) within 1 mm

#### Scenario: [drag.distance#short] Stopped short of a stand, in centimetres
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0), units Centimetres
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0)
  and the button is still held
- **THEN** the move line runs from (0, 0) to (75, 0), each end within 1 mm, and the move label
  reads `7.5 cm`

#### Scenario: [drag.distance#edge] Stopped by the table edge
- **GIVEN** a new game and the default view, units Inches
- **WHEN** the stand is left-dragged from its centre to the screen point over table plane point
  (950, 0), beyond the table, and the button is still held
- **THEN** the move label reads `35.5"` (902 mm)

### Requirement: [drag.straight] Shift keeps a drag on the facing line
While Shift is held during a drag that moves stands, the group SHALL move only along the line
through the grabbed stand's start centre in its unit's facing (`state.unit-centre`), or, for an
Alt-drag, the stand's own facing, or across it (`drag.sideways`): to the pointer's target
projected onto that line, shortened to keep every stand on the table, then stopped
short of other stands (`drag.contact`) and snapped along it (`snap.straight`). Shift is read
live. Release applies the drawn offset.

#### Scenario: [drag.straight#ahead] Straight ahead
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (40, 200)
- **THEN** before release the stand is drawn at x 0 and y 200 within 2 mm
- **AND** after release exactly one `units.move` is applied and the stand is at x 0 and y 200
  within 2 mm in the game state

#### Scenario: [drag.straight#back] Straight back
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (-30, -100) and the button is still held
- **THEN** the stand is drawn at x 0 and y -100 within 2 mm

#### Scenario: [drag.straight#turned] Along a turned facing
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (0, 0) facing 450
- **WHEN** it is left-dragged with Shift held from its centre to the screen point over table
  point (100, 0) and the button is still held
- **THEN** the stand is drawn centred at (50, 50) within 2 mm, and its centre's x and y differ
  by at most 1 mm

#### Scenario: [drag.straight#live] Pressing and releasing Shift mid-drag
- **GIVEN** a new game in the default view, and the stand being dragged from its centre without
  Shift, with the pointer over table point (40, 200)
- **WHEN** Shift is pressed, and then released, without the pointer moving
- **THEN** the stand is drawn at (40, 200), then at (0, 200), then at (40, 200) again, each
  within 2 mm
- **AND** no command has been applied

#### Scenario: [drag.straight#edge] Stopping on the line at the table edge
- **GIVEN** the default view of a game with one round stand 25 mm across at (850, 0) facing 450
- **WHEN** it is left-dragged with Shift held from its centre to the screen point over table
  plane point (950, 100), beyond the table, and the button is still held
- **THEN** the stand is drawn centred at (902, 52) within 1 mm, not slid along the edge
- **AND** the move label in Inches reads `2.9"` (73.5 mm)

#### Scenario: [drag.straight#contact] Short of a stand on the line
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) facing 0 and
  a round stand `B` 25 mm across at (0, 100)
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (20, 100) and the button is still held
- **THEN** `A` is drawn centred at (0, 75) within 1 mm

#### Scenario: [drag.straight#group] The grabbed unit's facing moves the group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) facing 0 and
  `B` at (-200, 0) facing 900, in two units, both selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (50, 100) and released
- **THEN** exactly one `units.move` naming both units is applied
- **AND** `A` is at (0, 100) and `B` at (-200, 100), each within 2 mm

#### Scenario: [drag.straight#unit-facing] A skirmish unit moves along its unit's facing
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  facing 0 (first in the unit) and `B` at (50, 0) facing 900
- **WHEN** `B` is left-dragged with Shift held from its centre to the screen point over table
  point (60, 130) and the button is still held
- **THEN** `A` is drawn at (0, 130) and `B` at (50, 130), each within 2 mm

#### Scenario: [drag.straight#stand] An Alt-dragged stand moves along its own facing
- **GIVEN** the unit of `drag.straight#unit-facing`, with nothing selected
- **WHEN** `B` is left-dragged with Alt and Shift held from its centre to the screen point over
  table point (150, 30) and released
- **THEN** exactly one `stand.move` for `B` is applied, `B` is at (150, 0) within 2 mm, and `A`
  is still at (0, 0)

### Requirement: [select.box] Left-dragging empty table draws a selection box
Outside measure mode, a left press without Ctrl over the table plane, not over a stand, a loose
token or the rotate handle, then pointer movement SHALL draw a selection box: the rectangle on
screen, aligned with the view, from the pressed table point's place on screen to the pointer.
The pressed corner stays on its table point as the camera moves, and edge panning continues. A
release, even outside the window, selects (`select.box-catch`); Escape ends the box. A box
applies no command.

#### Scenario: [select.box#drawn] The box follows the pointer
- **GIVEN** a new game in the default view
- **WHEN** the left button is pressed over table point (-500, 300) and the pointer moves to the
  screen point over table point (-300, 100), with the button still held
- **THEN** a selection box is shown whose opposite corners are the screen points over
  (-500, 300) and (-300, 100), each within 1 px
- **AND** no command has been applied and the camera's focus, distance, yaw and pitch are
  unchanged

#### Scenario: [select.box#escape] Escape cancels the box
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0) in two units, and `B`'s unit selected
- **WHEN** the left button is pressed over table point (-100, 100), the pointer moves to the
  screen point over (100, -100), Escape is pressed, and then the button is released
- **THEN** no selection box is shown after Escape, the selection is `B`'s unit, and no command
  has been applied

#### Scenario: [select.box#release-outside] Release outside the window
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0), nothing
  selected, and a box dragged from the screen point over table point (-100, 100) to the one
  over (100, -100)
- **WHEN** the pointer leaves the browser window and the button is released there
- **THEN** `A`'s unit is selected and no selection box is shown

#### Scenario: [select.box#edge-pan] The box grows while the view pans
- **GIVEN** a 3D view 1280 × 720 px with focus (-500, 0), distance 1000 mm, yaw 0° and pitch 0°,
  and a game with one 25 × 25 mm rect stand `A` at (600, 50), nothing selected
- **WHEN** the left button is pressed over table point (-400, 100), the pointer moves to
  x = 1270 px at mid-height and rests there for 1 s with the button held, and is released
- **THEN** before release the focus has moved east and the box's pressed corner is at the
  screen point over table point (-400, 100) within 1 px
- **AND** after release `A`'s unit is selected

#### Scenario: [select.box#off-table] A press beyond the table edge starts a box
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (890, 0), nothing
  selected
- **WHEN** the left button is pressed over table plane point (930, 30), beyond the table, the
  pointer moves to the screen point over (850, -30) and is released
- **THEN** `A`'s unit is selected

### Requirement: [select.box-catch] A box selects the units or stands it catches
On release, a stand SHALL be caught when its centre on the table appears on screen in the box
or on its border. Without Alt the box selects the units holding a caught stand; with Alt,
the caught stands. Without Shift these replace the selection; an empty box clears it. With
Shift they are added after it and none is removed, unless the selection is of another kind
(units, stands or loose tokens), which they replace. New units join in game order; new stands
by unit in game order, then unit order.

#### Scenario: [select.box-catch#units] A box selects the units it catches
- **GIVEN** the default view of a game whose units, in this order, hold the 25 × 25 mm rect
  stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0), with `C`'s unit selected
- **WHEN** a box is dragged from the screen point over table point (-300, 100) to the one over
  (50, -100) and released
- **THEN** the selection is the units of `A` and `B`, in that order, and no command has been
  applied

#### Scenario: [select.box-catch#regiment] One caught stand selects its whole regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, nothing
  selected
- **WHEN** a box is dragged from the screen point over table point (-20, -40), off every base,
  to the one over (10, -70) and released, catching only `S7`
- **THEN** the selection is the regiment's unit and all seven stands have a highlight

#### Scenario: [select.box-catch#alt] Alt boxes stands
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  unit selected
- **WHEN** a box is dragged with Alt held from the screen point over table point (70, -20), off
  every base, to the one over (20, -45) and released
- **THEN** the selection is the stands `S5` and `S6`, in that order

#### Scenario: [select.box-catch#empty] A box over nothing clears the selection
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** a box is dragged from the screen point over table point (-500, 300) to the one over
  (-300, 100) and released
- **THEN** nothing is selected

#### Scenario: [select.box-catch#shift] Shift adds after the selection
- **GIVEN** the game of `select.box-catch#units` in the default view, with `C`'s unit and then
  `A`'s unit selected
- **WHEN** a box is dragged with Shift held from the screen point over table point (-300, 100)
  to the one over (50, -100) and released
- **THEN** the selection is the units of `C`, `A` and `B`, in that order

#### Scenario: [select.box-catch#shift-kind] Shift with units replaces a stand selection
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` and a
  one-stand unit whose 25 × 25 mm rect stand `B` is at (200, 0), with the stand `S1` selected
- **WHEN** a box is dragged with Shift held from the screen point over table point (150, 50)
  to the one over (250, -50) and released
- **THEN** the selection is `B`'s unit alone

#### Scenario: [select.box-catch#screen] The box is a rectangle on screen
- **GIVEN** a game with one-stand units holding 25 × 25 mm rect stands `A` at (0, 80) and `B`
  at (70, 70), seen with focus (0, 0), distance 1000 mm, yaw 45° and pitch 0°
- **WHEN** a box is dragged from the screen point over table point (-100, 0) to the one over
  (100, 0) and released
- **THEN** the selection is `A`'s unit alone: on the table the box covers the square with
  corners (-100, 0), (0, 100), (100, 0) and (0, -100)

### Requirement: [select.box-preview] The highlight previews a box's selection
While a box is dragged, the highlight (`select.highlight`) SHALL show the selection a release
at that moment would make; the selection itself changes only on release. As during any drag,
no rotate handle or unit label is shown, and Q, E, Delete, Backspace, undo and redo do
nothing.

#### Scenario: [select.box-preview#live] The highlight follows the box
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0) in two units, and `B`'s unit selected
- **WHEN** a box is dragged from the screen point over table point (-50, 50) to the one over
  (50, -50), with the button still held, and then Escape is pressed
- **THEN** while the button is held only `A` has a highlight and the selection is still `B`'s
  unit
- **AND** after Escape only `B` has a highlight

#### Scenario: [select.box-preview#paused] Stand tools pause during a box
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** a box is dragged from the screen point over table point (-100, 100) to the one over
  (10, -10), over the stand, and E and Delete are pressed with the button still held
- **THEN** while the button is held no rotate handle and no unit label are shown, the cursor
  is `default`, and no command has been applied
- **AND** after release the unit is selected and the rotate handle is drawn

### Requirement: [select.menu] The "Select" menu
The "Select" section of the toolbar's "Edit" menu SHALL hold "Select all", reading the hint
"Ctrl+A" (or "⌘A" on macOS), and "Deselect all", reading "Esc". "Select all" makes every unit
of the game, in game order, the selection; it is disabled when the game has no units. "Deselect
all" clears the selection; it is disabled when nothing is selected. Both work in measure mode
and apply no command. Elsewhere, the "Select" menu means this section.

#### Scenario: [select.menu#items] Select all, then deselect all
- **GIVEN** the app on Windows with a game whose units, in this order, hold the 25 × 25 mm rect
  stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0), with the stand `A` selected with
  Alt
- **WHEN** the "Edit" menu is opened, "Select all" is chosen, the menu is opened again and
  "Deselect all" is chosen
- **THEN** the first time the menu shows "Select all" with "Ctrl+A" and "Deselect all" with
  "Esc", both enabled, under the heading "Select"
- **AND** after "Select all" the selection is the units of `A`, `B` and `C`, in that order, and
  after "Deselect all" nothing is selected, and no command has been applied

#### Scenario: [select.menu#disabled] Nothing to select or deselect
- **GIVEN** a game with no stands, and separately a new game with nothing selected
- **WHEN** the "Edit" menu is opened in each
- **THEN** "Select all" is disabled in the first and enabled in the second, and "Deselect all"
  is disabled in both

#### Scenario: [select.menu#measure] Selecting all while measuring
- **GIVEN** a new game in the default view with nothing selected and the Ruler tool on
- **WHEN** "Select all" is chosen in the "Edit" menu
- **THEN** the unit is selected and its stand has a highlight, and the Ruler tool is still on

#### Scenario: [select.menu#mac] The hint on macOS
- **GIVEN** the app on macOS
- **WHEN** the "Edit" menu is opened
- **THEN** "Select all" reads the hint "⌘A"

### Requirement: [select.all-keys] Ctrl+A selects every unit
Ctrl+A (Cmd+A on macOS) SHALL do what "Select all" does (`select.menu`) and replace the
browser's own select-all. The letter follows whatever the keyboard layout
types, upper or lower case. It works in measure mode, and does nothing during a drag, turn or
box, or while a menu or dialog is open or a form control has focus.

#### Scenario: [select.all-keys#windows] Ctrl+A on Windows
- **GIVEN** the app on Windows with the game of `select.menu#items`, nothing selected
- **WHEN** Ctrl+A is pressed
- **THEN** the selection is the units of `A`, `B` and `C`, in that order, and the key press's
  default action is prevented

#### Scenario: [select.all-keys#mac] Cmd+A on macOS
- **GIVEN** the app on macOS with a new game, nothing selected
- **WHEN** Ctrl+A is pressed, then Cmd+A
- **THEN** nothing is selected after Ctrl+A, and the unit is selected after Cmd+A

#### Scenario: [select.all-keys#paused] Ctrl+A paused
- **GIVEN** the app on Windows with the game of `select.menu#items` in the default view, and
  `A`'s unit selected
- **WHEN** "Rename…" is chosen in "Edit unit" and Ctrl+A is pressed in the Name field; then the
  dialog is cancelled, a box is dragged from the screen point over table point (-500, 300) to
  the one over (-300, 100), and Ctrl+A is pressed with the button still held
- **THEN** the key press's default action is not prevented in the field, and after each press
  the selection is still `A`'s unit alone

### Requirement: [wheel.handles] Selected units show a wheel handle behind each rear corner
When the rotate handle's conditions hold apart from the selection (`rotate.handle`) and exactly
one unit is selected, or several units that all face the same way (`state.unit-centre`), a
wheel handle SHALL be drawn at each rear corner of their wheel frame (`state.wheel-frame`), its
ball 15 mm from the corner, back along their facing and out to its side at 45° (10.6 mm each
way). A selection of stands, or of units facing different ways, shows no wheel handle.

#### Scenario: [wheel.handles#stand] Handles of a one-stand unit
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** wheel handles are drawn centred at (-23.1, -23.1) and (23.1, -23.1), and the rotate
  handle at (0, -27.5), each within 0.5 mm

#### Scenario: [wheel.handles#regiment] Handles of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** wheel handles are drawn centred at (-23.1, -73.1) and (73.1, -73.1) within 0.5 mm

#### Scenario: [wheel.handles#group] Two handles for a line of units
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`
- **WHEN** a stand of `U1` is clicked, and then a stand of `U2` is Shift+clicked
- **THEN** exactly two wheel handles are drawn, centred at (-23.1, -23.1) and (173.1, -23.1)
  within 0.5 mm, and the rotate handle is drawn centred at (75, -27.5) (`rotate.block-handle`)

#### Scenario: [wheel.handles#mixed] No handles for units facing different ways
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) facing 0 and
  `B` at (-200, 0) facing 900, in two units
- **WHEN** `A` is clicked, and then `B` is Shift+clicked
- **THEN** two wheel handles are drawn after the first click, and none after the second

#### Scenario: [wheel.handles#stands] No handles for a stand selection
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  and `B` at (100, 0)
- **WHEN** `A` is clicked with Alt held
- **THEN** no wheel handle is drawn, and the rotate handle is drawn centred at (0, -27.5) within
  0.5 mm

#### Scenario: [wheel.handles#paused] No handles in measure mode
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the Ruler tool is turned on
- **THEN** no wheel handle is drawn
- **AND** after the Ruler tool is turned off, both wheel handles are drawn again

### Requirement: [wheel.release] Releasing or cancelling a wheel
Releasing a wheel handle SHALL apply exactly one `units.wheel` with the drawn turn; a release
with no turn, or Escape, applies none, and Escape restores the units as they were and keeps the
selection. The cursor is `grab` over a wheel handle and `grabbing` while wheeling.

#### Scenario: [wheel.release#escape] Escape cancels a wheel
- **GIVEN** the drag of `wheel.swing#right` before release
- **WHEN** Escape is pressed, then the button is released
- **THEN** `A`, `B` and `C` are drawn at (0, 0), (25, 0) and (50, 0) facing 0, no command has
  been applied, and the unit is still selected

#### Scenario: [wheel.release#still] A press without a turn applies nothing
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the wheel handle at (-23.1, -23.1) is pressed and released without the pointer moving
- **THEN** no command is applied

#### Scenario: [wheel.release#cursor] Cursor over and on a wheel handle
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the pointer moves over the wheel handle at (23.1, -23.1), presses the left button and
  moves, then releases over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

### Requirement: [wheel.feedback] A wheel shows how far it went
While wheeling, each wheeled stand SHALL have a ghost at its start (`drag.ghost`), the dragged
handle is drawn where the wheel leaves it and no other handle is drawn, an arc centred on the
pivot runs from the travelling front corner's start to its drawn place, and a wheel label
anchored at that drawn corner reads the arc's length: the frame's width × the drawn turn in
radians, in the chosen units (`measure.format`). All of them disappear on release and Escape.

#### Scenario: [wheel.feedback#label] Distance wheeled in inches
- **GIVEN** the drag of `wheel.swing#right` before release, units Inches
- **WHEN** the pointer is still held over table point (26.9, 98.1)
- **THEN** ghosts are drawn centred at (0, 0), (25, 0) and (50, 0) within 0.5 mm
- **AND** an arc centred at (62.5, 12.5) with radius 75 mm runs from (-12.5, 12.5) to
  (62.5, 87.5), each end within 1 mm
- **AND** the wheel label reads `4.6"` (117.8 mm) and is anchored at (62.5, 87.5) within 1 mm
- **AND** only the dragged handle is drawn, centred at (26.9, 98.1) within 1 mm

#### Scenario: [wheel.feedback#centimetres] Wheeling back, in centimetres
- **GIVEN** the drag of `wheel.swing#left` before release, units Centimetres
- **WHEN** the pointer is still held over table point (23.1, 98.1)
- **THEN** the wheel label reads `11.8 cm` and is anchored at (-12.5, 87.5) within 1 mm

#### Scenario: [wheel.feedback#group] The whole line's width counts
- **GIVEN** the drag of `wheel.swing#group` before release, units Inches
- **WHEN** the pointer is still held over table point (126.9, 198.1)
- **THEN** six ghosts are drawn and the wheel label reads `10.8"` (274.9 mm)

#### Scenario: [wheel.feedback#edge] A wheel stopped by the table edge reads short
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (902, 0) facing 0,
  its unit selected, units Inches
- **WHEN** the wheel handle at (878.9, -23.1) is left-dragged to the screen point over table
  point (914.5, 62.9) (a turn of 135°) and the button is still held
- **THEN** the stand is drawn facing a value from 900 to 925, and the wheel label reads `1.5"`
  or `1.6"`, not `2.3"`

#### Scenario: [wheel.feedback#ends] Release and Escape remove the feedback
- **GIVEN** the drag of `wheel.swing#right` before release, and separately the same drag again
- **WHEN** the button is released the first time, and Escape is pressed the second time
- **THEN** each time no ghost, arc or wheel label is shown afterwards, and both wheel handles
  are drawn at the unit's rear corners again

### Requirement: [rotate.stick] A handle's stick reaches out to its ball
Every rotate handle and wheel handle SHALL be drawn as a ball on a 15 mm stick. The ball is
centred where the handle is placed, and the stick runs straight to it from what the handle
turns: from the footprints' farthest point that way for a rotate handle (`rotate.handle`,
`terrain-turn.handle`), and from its rear corner for a wheel handle (`wheel.handles`). The ball
is the end away from what it turns.

#### Scenario: [rotate.stick#rotate] Stick of a stand's rotate handle
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** the rotate handle's stick runs from (0, -12.5) to its ball at (0, -27.5), each end
  within 0.5 mm

#### Scenario: [rotate.stick#wheel] Sticks of the wheel handles
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** the wheel handles' sticks run from (-12.5, -12.5) to a ball at (-23.1, -23.1), and
  from (12.5, -12.5) to a ball at (23.1, -23.1), each end within 0.5 mm

#### Scenario: [rotate.stick#terrain] Stick of a terrain piece's rotate handle
- **GIVEN** terrain mode on and a game with a `house` at (0, 0) facing 0 (152 × 102 mm)
- **WHEN** the house is clicked
- **THEN** the rotate handle's stick runs from (0, 51) to its ball at (0, 66), each end within
  0.5 mm

### Requirement: [wheel.swing] Dragging a wheel handle swings the selected units
Left-dragging a wheel handle SHALL wheel the selected units about the opposite front corner:
the rear-left handle about the `right` pivot and the rear-right one about the `left`
(`state.wheel-units`). The turn is the angle at the pivot from the pointer's table point at the
press to its table point now, positive clockwise, from -180° to 180°, to the nearest 0.1°, or
as `wheel.snap` says with Shift held, read live. The units are drawn as `units.wheel` would
leave them.

#### Scenario: [wheel.swing#right] Wheeling right
- **GIVEN** the default view of a game holding only the rank of `state.wheel-units#right`,
  selected
- **WHEN** the wheel handle at (-23.1, -23.1) is left-dragged to the screen point over table
  point (26.9, 98.1) and released
- **THEN** exactly one `units.wheel` is applied, with pivot `right` and turn 900
- **AND** `A`, `B` and `C` are at (50, 75), (50, 50) and (50, 25), each facing 900

#### Scenario: [wheel.swing#left] Wheeling back with the other handle
- **GIVEN** the default view of a game holding only the rank of `state.wheel-units#right`,
  selected
- **WHEN** the wheel handle at (73.1, -23.1) is left-dragged to the screen point over table
  point (23.1, 98.1) and released
- **THEN** exactly one `units.wheel` is applied, with pivot `left` and turn -900
- **AND** `A`, `B` and `C` are at (0, 25), (0, 50) and (0, 75), each facing 2700

#### Scenario: [wheel.swing#tenths] Tenths of a degree
- **GIVEN** the game of `wheel.swing#right`, with the wheel handle at (-23.1, -23.1) being
  dragged
- **WHEN** the pointer is over table point (1.8, 82.6) (a turn of 71.69°)
- **THEN** the stands are drawn facing 717
- **AND** the game state's facings are still 0 and no command has been applied

#### Scenario: [wheel.swing#group] A line of units wheels as one
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`, both selected
- **WHEN** the wheel handle at (-23.1, -23.1) is left-dragged to the screen point over table
  point (126.9, 198.1) and released
- **THEN** exactly one `units.wheel` naming both units is applied, with pivot `right` and turn
  900
- **AND** the stands are where `state.wheel-units#group` puts them

### Requirement: [wheel.snap] Shift wheels a whole number of units
With Shift held, a wheel's turn SHALL make the travelling front corner's arc a whole number of
the chosen units (inches or centimetres). The pointer's arc, the frame's width × the pointer's
angle (`wheel.swing`) in radians, is rounded to the nearest whole unit with `Math.round`. The
turn is that arc ÷ the width in radians, to the nearest 0.1°, with the pointer's sign and at
most 180°. Shift is read live; a snap to 0 turns nothing.

#### Scenario: [wheel.snap#inches] Two inches, not 2.3
- **GIVEN** the game of `wheel.swing#right`, units Inches, with the wheel handle at
  (-23.1, -23.1) being dragged
- **WHEN** the pointer is over table point (-23.4, 47.3) (a turn of 44.64°, an arc of 58.4 mm),
  first without and then with Shift held
- **THEN** the stands are drawn facing 446 with the wheel label reading `2.3"`, and then facing
  388 with the label reading `2.0"`
- **AND** the game state's facings are still 0 and no command has been applied

#### Scenario: [wheel.snap#centimetres] Whole centimetres
- **GIVEN** the game of `wheel.swing#right`, units Centimetres, with the wheel handle at
  (-23.1, -23.1) being dragged with Shift held
- **WHEN** the pointer is over table point (-19.5, 55.8) (a turn of 50.42°, an arc of 66.0 mm)
- **THEN** the stands are drawn facing 535 and the wheel label reads `7.0 cm`

#### Scenario: [wheel.snap#back] Wheeling back snaps the same way
- **GIVEN** the game of `wheel.swing#right`, units Inches, with the wheel handle at
  (-23.1, -23.1) being dragged with Shift held
- **WHEN** the pointer is over table point (7.5, -62.2) (a turn of -31.05°, an arc of 40.6 mm),
  and the button is released
- **THEN** the stands are drawn facing 3212 and the wheel label reads `2.0"` before release
- **AND** exactly one `units.wheel` is applied, with pivot `right` and turn -388

#### Scenario: [wheel.snap#zero] Under half a unit wheels nothing
- **GIVEN** the game of `wheel.swing#right`, units Inches, with the wheel handle at
  (-23.1, -23.1) being dragged with Shift held
- **WHEN** the pointer is over table point (-27.1, -11.2) (a turn of 7.77°, an arc of 10.2 mm),
  and the button is released
- **THEN** the stands are drawn facing 0 before release, and no command is applied

#### Scenario: [wheel.snap#half-turn] A snap past 180° stops at 180°
- **GIVEN** a new game in the default view with its unit selected, units Centimetres
- **WHEN** the wheel handle at (-23.1, -23.1) is left-dragged with Shift held to the screen point
  over table point (47.5, 48.7) (a turn of 179.03°, an arc of 78.1 mm), and the button is
  still held
- **THEN** the stand is drawn facing 1800 and the wheel label reads `7.9 cm` (8 cm would need
  a turn of 183.3°)

### Requirement: [snap.edges] A unit's contact edges
A close-order unit's contact edges SHALL be the four sides of its wheel frame
(`state.wheel-frame`). A skirmish unit's contact edges SHALL be the four sides of each of its
rect stands' footprints (`state.footprint`); its round and oval stands have none. Each edge
faces outward, away from the frame or stand it bounds.

#### Scenario: [snap.edges#regiment] A regiment snaps by its block's side
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` (its frame
  spans x -12.5 to 62.5 and y -62.5 to 12.5) and a one-stand unit whose 25 × 25 mm rect stand
  `B` is at (100, 0) facing 0
- **WHEN** `S1` is left-dragged from its centre to the screen point over table point (22, 0)
  and the button is still held
- **THEN** `S1` is drawn at (25, 0) and `S3` at (75, 0), each within 0.1 mm: the frame's right
  side touches `B` with their front ends flush

#### Scenario: [snap.edges#round] Round stands don't snap
- **GIVEN** the default view of a game with a one-stand unit whose round stand `A` 25 mm across
  is at (0, 0), and a one-stand unit whose 40 × 20 mm rect stand `B` is at (0, 50) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 25)
  (3 mm short of `B`) and the button is still held
- **THEN** `A` is drawn at (2, 25) within 0.1 mm

### Requirement: [snap.contact] A unit drag snaps into contact
While units are dragged (`drag.move`) and snapping is on (`snap.skip`), the drop SHALL snap when,
where `drag.contact` leaves it, a contact edge of a dragged unit faces one of an unselected
unit: their outward directions are opposite to within 5°, and the dragged edge's midpoint is
outside the other edge's line, at most 5 mm from it. The dragged units turn about that midpoint
until the edges are parallel, then move to touch: at most 0.2 mm apart, not overlapping.

#### Scenario: [snap.contact#front] Front to front
- **GIVEN** the default view of a game with two one-stand units: `A`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `B`'s 40 × 20 mm rect stand at (0, 50) facing 1800 (its front edge on
  y 40)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (0, 30) within 0.1 mm, facing 0, its front edge on `B`'s
- **AND** the game state still has `A` at (0, 0) and no command has been applied

#### Scenario: [snap.contact#too-far] More than 5 mm away doesn't snap
- **GIVEN** the game of `snap.contact#front`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 24)
  (6 mm short of `B`) and the button is still held
- **THEN** `A` is drawn at (2, 24) within 0.1 mm

#### Scenario: [snap.contact#side] Side by side
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (200, 0) facing 0
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (43, 3) and
  the button is still held
- **THEN** `A` is drawn at (40, 0) within 0.1 mm: its left side on `B`'s right side, front
  edges in line

#### Scenario: [snap.contact#back] Back to back
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (0, -200) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, -23)
  and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm, facing 1800: the two rear edges touch

#### Scenario: [snap.contact#turn] A unit 3° off is squared up
- **GIVEN** the game of `snap.contact#front`, but with `B` facing 1830
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (1, 27) and
  the button is still held
- **THEN** `A` is drawn facing 30, centred at (-1.0, 30.0) within 0.2 mm, its front edge at
  most 0.2 mm from `B`'s and not overlapping `B`

#### Scenario: [snap.contact#too-steep] More than 5° off doesn't snap
- **GIVEN** the game of `snap.contact#front`, but with `B` facing 1860
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (0, 25) and
  the button is still held
- **THEN** `A` is drawn at (0, 25) within 0.1 mm, facing 0

### Requirement: [snap.align] A snap lines the edges up
Once the edges touch, the dragged units SHALL slide along them by the shortest of these shifts
that is at most 5 mm: the one that puts the two edges' ends flush on one side, on the other
side, or their midpoints together. If none is, they don't slide.

#### Scenario: [snap.align#corner] Corners flush with the end of a line
- **GIVEN** the default view of a game with a close-order unit `B` of three 40 × 20 mm rect
  stands in one rank facing 0, at (-40, 0), (0, 0) and (40, 0), and a one-stand unit whose
  40 × 20 mm rect stand `A` is at (0, 200) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (-37, 23)
  and the button is still held
- **THEN** `A` is drawn at (-40, 20) within 0.1 mm: its front edge on `B`'s, with their west
  ends flush

#### Scenario: [snap.align#centre] Midpoints together
- **GIVEN** the game of `snap.align#corner`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (3, 23) and
  the button is still held
- **THEN** `A` is drawn at (0, 20) within 0.1 mm

#### Scenario: [snap.align#free] Touching, with no slide
- **GIVEN** the game of `snap.align#corner`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (20, 23)
  and the button is still held
- **THEN** `A` is drawn at (20, 20) within 0.1 mm

### Requirement: [snap.choice] The nearest snap that fits wins
Of the snaps that `snap.contact` and `snap.align` allow, the drag SHALL take the one that moves
the dragged edge's midpoint least, then the one that turns least. Any dragged unit may snap;
the selection moves and turns as one. A snap is skipped if its edges then share less than 1 mm,
or if it would leave a dragged stand off the table or overlapping an unselected stand
(`state.overlap`). With none left, the drag is drawn where `drag.contact` leaves it.

#### Scenario: [snap.choice#nearest] The nearer edge wins
- **GIVEN** the game of `snap.contact#front`, and a third one-stand unit whose 40 × 20 mm rect
  stand `C` is at (46, 27) facing 0 (its left side 4 mm from `A`'s right side at (2, 27))
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (0, 30) within 0.1 mm: snapped to `B`, a 3.6 mm move, not to `C`,
  a 4 mm move

#### Scenario: [snap.choice#blocked] A snap onto another stand is skipped
- **GIVEN** the game of `snap.contact#front`, and a round stand `D` 25 mm across at (-32, 25)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (2, 27) within 0.1 mm (snapped to (0, 30) it would overlap `D`)

#### Scenario: [snap.choice#group] Another selected unit snaps for the group
- **GIVEN** the game of `snap.contact#front`, but with `B` at (-100, 50), and a third one-stand
  unit whose 40 × 20 mm rect stand `E` is at (-100, 0) facing 0, with `A`'s and `E`'s units
  selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `E` is drawn at (-100, 30) and `A` at (0, 30), each within 0.1 mm

#### Scenario: [snap.choice#no-overlap] Edges that don't share a stretch don't snap
- **GIVEN** the game of `snap.contact#front`, but with `B` at (100, 50)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (2, 27) within 0.1 mm

### Requirement: [snap.release] Releasing a snapped drag
Releasing a snapped drag SHALL apply exactly one `units.move` naming every selected unit that
leaves them where they are drawn: with `turn` (`state.move-turn`) only if the snap turned them.
While snapped, the move line and label (`drag.distance`) run to the grabbed stand's drawn
centre.

#### Scenario: [snap.release#move] A snap that only slides
- **GIVEN** the drag of `snap.contact#front` before release, units Inches
- **WHEN** the button is released
- **THEN** before release the move label reads `1.2"` (30 mm)
- **AND** exactly one `units.move` naming `A`'s unit by (0, 30), without `turn`, is applied, and
  `A` is at (0, 30) facing 0 in the game state

#### Scenario: [snap.release#turn] A snap that turns
- **GIVEN** the drag of `snap.contact#turn` before release
- **WHEN** the button is released
- **THEN** exactly one `units.move` naming `A`'s unit, with `turn.by` 30, is applied
- **AND** `A` faces 30 and is centred at (-1.0, 30.0) within 0.2 mm in the game state, not
  overlapping `B`

#### Scenario: [snap.release#group] The whole selection moves
- **GIVEN** the drag of `snap.choice#group` before release
- **WHEN** the button is released
- **THEN** exactly one `units.move` naming both selected units by (0, 30) is applied, and `A`
  is at (0, 30) and `E` at (-100, 30)

### Requirement: [snap.straight] With Shift, a drag snaps only along its line
With Shift held (`drag.straight`), a drag SHALL snap only to an edge that already exactly faces
a dragged edge and faces along the drag's line, either way along it, whether that line is the
facing line or the line across it (`drag.sideways`). The units move along the line to touch it,
if they are at most 5 mm short, without turning or sliding along the edge.

#### Scenario: [snap.straight#side] Closing up beside a unit
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (-100, 0) facing 0
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (-43, 3) and the button is still held
- **THEN** `A` is drawn at (-40, 0) within 0.1 mm: its right edge on `B`'s left edge

#### Scenario: [snap.straight#column] Closing up behind a unit
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (0, -100) facing 0
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm: its front edge on `B`'s rear edge

#### Scenario: [snap.straight#no-slide] No sideways slide
- **GIVEN** the game of `snap.straight#column`, but with `B` at (2, 0)
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm

#### Scenario: [snap.straight#no-turn] No turn
- **GIVEN** the game of `snap.straight#column`, but with `B` facing 30
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -23) within 0.1 mm, facing 0

### Requirement: [snap.skip] When a drag doesn't snap
A drag SHALL NOT snap while Ctrl or Cmd is held, read live as Shift is (`drag.straight`), or
while the "Snap" toggle is off (`snap.toggle`). Alt-drags of stands (`drag.alt`), swaps
(`drag.swap`), wheels and turns never snap.

#### Scenario: [snap.skip#keys] Ctrl or Cmd held mid-drag
- **GIVEN** the drag of `snap.contact#front` before release, with `A` drawn at (0, 30)
- **WHEN** Ctrl is pressed, then released, then Cmd is pressed, without the pointer moving,
  and the button is released with Cmd still held
- **THEN** `A` is drawn at (2, 27), then (0, 30), then (2, 27), each within 0.1 mm
- **AND** exactly one `units.move` by (2, 27) is applied

#### Scenario: [snap.skip#off] Snap toggled off
- **GIVEN** the game of `snap.contact#front`, with the "Snap" toggle off
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  released
- **THEN** `A` is at (2, 27) in the game state

#### Scenario: [snap.skip#alt] Alt-dragging a stand doesn't snap
- **GIVEN** the game of `snap.contact#front`
- **WHEN** `A` is left-dragged with Alt held from its centre to the screen point over table
  point (2, 27) and released
- **THEN** exactly one `stand.move` is applied and `A` is at (2, 27) in the game state

### Requirement: [snap.contact-line] A contact line shows the snap
While a drag is drawn snapped, a contact line SHALL be drawn on the table along the stretch where
the two touching edges meet. It disappears when the drag is no longer snapped, on release and on
Escape.

#### Scenario: [snap.contact-line#front] The shared front edge
- **GIVEN** the drag of `snap.contact#front` before release
- **WHEN** the pointer is still held over table point (2, 27)
- **THEN** a contact line runs from (-20, 40) to (20, 40), each end within 1 mm

#### Scenario: [snap.contact-line#corner] Only the shared stretch
- **GIVEN** the drag of `snap.align#corner` before release
- **WHEN** the pointer is still held over table point (-37, 23)
- **THEN** a contact line runs from (-60, 10) to (-20, 10), each end within 1 mm

#### Scenario: [snap.contact-line#gone] The line goes with the snap
- **GIVEN** the drag of `snap.contact#front` before release, and separately the same drag again
- **WHEN** the pointer moves on to table point (2, 24) and back to (2, 27), then the button is
  released; and the second time Escape is pressed
- **THEN** no contact line is shown at (2, 24), one is shown again at (2, 27), and none is shown
  after the release or after Escape

### Requirement: [snap.toggle] The "Snap" toggle
The toolbar's "Snap" button SHALL be a toggle, shown pressed while snapping is on. Clicking it
turns snapping off or on and applies no command. Snapping is on when no choice is saved
(`snap.storage`).

#### Scenario: [snap.toggle#click] Turning snapping off and on
- **GIVEN** no saved snap choice
- **WHEN** the app loads, and the "Snap" button is clicked twice
- **THEN** it is pressed on load, not pressed after the first click and pressed after the
  second, and no command has been applied

### Requirement: [snap.storage] The snap choice is remembered in this browser
The snap choice SHALL be stored in the browser's `localStorage` under the key `wargaming.snap`,
as JSON text of exactly `true` or `false`, and restored on the next load. A missing value, or
any other text, means on.

#### Scenario: [snap.storage#format] Stored text and reload
- **WHEN** the player turns snapping off, on and off again with the "Snap" button, and the page
  is reloaded
- **THEN** `localStorage["wargaming.snap"]` is exactly `false`, then `true`, then `false`
- **AND** after the reload the "Snap" button is not pressed

#### Scenario: [snap.storage#garbage] Unrecognised saved value
- **GIVEN** the saved snap text is `"false"` (with the quotes), and, separately, `0`
- **WHEN** the app loads
- **THEN** each time the "Snap" button is pressed

### Requirement: [drag.sideways] Shift drags sideways when the pointer is off to the side
A Shift drag (`drag.straight`) SHALL keep to the line across the facing, through the same start
centre, when the pointer's target is farther from that centre across the facing than along it,
by more than 0.1 mm; otherwise it keeps to the facing line. The line is chosen again at every
pointer move and every Shift press, so one drag can switch between the two.

#### Scenario: [drag.sideways#right] Straight to the right
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (200, 40)
- **THEN** before release the stand is drawn at x 200 and y 0 within 2 mm
- **AND** after release exactly one `units.move` is applied and the stand is at x 200 and y 0
  within 2 mm in the game state

#### Scenario: [drag.sideways#turned] Across a turned facing
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (0, 0) facing 450
- **WHEN** it is left-dragged with Shift held from its centre to the screen point over table
  point (100, -80) and the button is still held
- **THEN** the stand is drawn centred at (90, -90) within 2 mm

#### Scenario: [drag.sideways#tie] An even split keeps to the facing line
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (100, 100) and the button is still held
- **THEN** the stand is drawn at x 0 and y 100 within 2 mm

#### Scenario: [drag.sideways#switch] The line follows the pointer
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (40, 200), and then, with the button still held, to the one over (200, 40)
- **THEN** the stand is drawn at (0, 200), and then at (200, 0), each within 2 mm
- **AND** no command has been applied

#### Scenario: [drag.sideways#stand] An Alt-dragged stand steps across its own facing
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  facing 0 (first in the unit) and `B` at (50, 0) facing 900, with nothing selected
- **WHEN** `B` is left-dragged with Alt and Shift held from its centre to the screen point over
  table point (70, -100) and released
- **THEN** exactly one `stand.move` for `B` is applied, `B` is at (50, -100) within 2 mm, and
  `A` is still at (0, 0)

### Requirement: [rotate.block-handle] Several units facing the same way show one rotate handle
When the rotate handle's conditions hold apart from the selection (`rotate.handle`) and several
units that all face the same way (`state.unit-centre`) are selected, one rotate handle SHALL be
drawn on the line from the centre of their wheel frame (`state.wheel-frame`) against their
facing, 15 mm beyond the frame's rear. Units facing different ways show none.

#### Scenario: [rotate.block-handle#line] Handle of two units side by side
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`
- **WHEN** a stand of `U1` is clicked, and then a stand of `U2` is Shift+clicked
- **THEN** one rotate handle is drawn, centred at (75, -27.5) within 0.5 mm

#### Scenario: [rotate.block-handle#column] Handle of a column of two ranks
- **GIVEN** the default view of a game holding only the units `U1` and `U3` of
  `state.turn-units#column`
- **WHEN** a stand of `U1` is clicked, and then a stand of `U3` is Shift+clicked
- **THEN** one rotate handle is drawn, centred at (25, -52.5) within 0.5 mm

### Requirement: [rotate.block-drag] Dragging a block's handle turns the units together
Left-dragging the rotate handle of several units SHALL turn them together about the centre of
their wheel frame to face away from the pointer's table point, to the nearest 0.1°, or 15° with
Shift held, by the shorter turn (a half turn is clockwise), drawn as `units.turn` would leave
them. Releasing applies exactly one `units.turn` naming them with the drawn turn; a release with
no turn, or Escape, applies none, and Escape restores them. Cursors are as in `rotate.drag`.

#### Scenario: [rotate.block-drag#quarter] A line turns to face east
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`, both selected
- **WHEN** their rotate handle is left-dragged to the screen point over table point (-25, 0)
  and released
- **THEN** exactly one `units.turn` naming `U1` and `U2` with turn 900 is applied
- **AND** the stands are where `state.turn-units#group` puts them, facing 900

#### Scenario: [rotate.block-drag#precision] Tenths of a degree, or 15° with Shift
- **GIVEN** the units of `rotate.block-drag#quarter`, both selected, and their rotate handle
  being dragged
- **WHEN** the pointer is over table point (-25, -30) (the frame's centre (75, 0) is at a
  bearing of 73.30° from it), first without and then with Shift held
- **THEN** every stand is drawn facing 733, and then 750
- **AND** every stand still faces 0 in the game state and no command has been applied

#### Scenario: [rotate.block-drag#escape] Escape cancels a block turn
- **GIVEN** the units of `rotate.block-drag#quarter`, both selected, and their rotate handle
  dragged to the screen point over table point (-25, 0)
- **WHEN** Escape is pressed, then the button is released
- **THEN** the stands are drawn at (0, 0), (25, 0), (50, 0), (100, 0), (125, 0) and (150, 0)
  facing 0, no command has been applied, and both units are still selected

### Requirement: [rotate.block-keys] Q and E turn several units together
When several units that all face the same way are selected, and the other conditions of
`rotate.keys` hold, each press or key repeat of Q or E SHALL apply one `units.turn` naming them,
with turn -150 (Q) or 150 (E), or -10 and 10 with Shift held.

#### Scenario: [rotate.block-keys#line] E and Shift+Q turn a line
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`, both selected
- **WHEN** E is pressed, then Shift+Q
- **THEN** one `units.turn` naming `U1` and `U2` is applied per press, with turn 150 and then
  -10, and all six stands face 150 and then 140
