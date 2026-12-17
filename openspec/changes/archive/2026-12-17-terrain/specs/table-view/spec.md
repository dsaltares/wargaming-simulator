## MODIFIED Requirements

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

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure and terrain modes, pressing the left mouse button on a stand without Alt and
moving the pointer SHALL drag the selected units (with Alt, see `drag.alt`). If the stand's unit
was not selected, it first becomes the only selected unit or, with Shift held, is added to them.
The units slide as one group so the table point grabbed stays under the pointer. Releasing
applies exactly one `units.move` naming every selected unit, with the offset rounded to whole
mm.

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

### Requirement: [drag.cursor] The cursor shows that stands can be grabbed
Outside measure and terrain modes, the pointer cursor SHALL be `grab` while over a stand and no
drag is in progress, `grabbing` during a drag of stands, and the default cursor elsewhere and
throughout a box drag (`select.box`).

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`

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

### Requirement: [select.click] Clicking selects one stand
The selection SHALL be either a set of units or a set of stands, never both. Outside measure and
terrain modes, a left click (press and release without moving, Ctrl not held) on a stand SHALL
make its unit the only selected unit, or, with Alt held, make the stand the only selected stand.
A click on empty table, or Escape with no drag, turn, menu or dialog in progress, SHALL clear
the selection. A left-drag starting on empty table selects as `select.box` says. Selecting
applies no command.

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

### Requirement: [rotate.handle] A selected stand shows a rotate handle
With no drag in progress and measure and terrain modes off, a rotate handle SHALL be drawn on
the table when exactly one unit is selected, or exactly one stand not held in close order. For a
unit, it is on the line from the unit's centre along its facing (`state.unit-centre`), 15 mm
beyond the farthest point of its footprints in that direction. For a stand, it is on the line
from its centre along its facing, 15 mm beyond its front. Otherwise no handle is drawn.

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
- **WHEN** nothing is selected, and then both units are selected
- **THEN** no rotate handle is drawn in either case

#### Scenario: [rotate.handle#regiment] Handle of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** a rotate handle is drawn centred at (25, 27.5) within 0.5 mm

#### Scenario: [rotate.handle#skirmish] Handle of a skirmish unit
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands at (0, 0) and
  (100, 0), both facing 0
- **WHEN** one of its stands is clicked
- **THEN** a rotate handle is drawn centred at (50, 27.5) within 0.5 mm

#### Scenario: [rotate.handle#regiment-stand] No handle for one stand of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked with Alt held
- **THEN** no rotate handle is drawn

### Requirement: [rotate.keys] Q and E turn the selected stand
With no drag or turn in progress, the keys in the physical Q and E positions SHALL turn 15°
counter-clockwise (Q) or clockwise (E), or 1° with Shift held, per press or key repeat: one
`unit.rotate` when exactly one unit is selected, or one `stand.rotate` when exactly one stand
that is in a skirmish unit or alone in its unit is selected. They do nothing otherwise, while a
menu or dialog is open, or while measure or terrain mode is on.

#### Scenario: [rotate.keys#steps] Q, E and Shift
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** E is pressed, then Q twice, then Shift+E
- **THEN** after each press one `unit.rotate` has been applied and the stand faces 150, 0,
  3450 and 3460 in turn

#### Scenario: [rotate.keys#several] Nothing with several selected
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both units selected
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
