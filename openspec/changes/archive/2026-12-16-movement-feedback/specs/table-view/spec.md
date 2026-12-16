## ADDED Requirements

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
length is the offset the move command would apply, so a move stopped short by the table edge or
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
Alt-drag, the stand's own facing, forward or back: to the pointer's target projected onto that
line, shortened along it to keep every stand on the table, then stopped short of other stands
(`drag.contact`). Shift is read live. Release applies the drawn offset.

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
  point (150, 30) and the button is still held
- **THEN** `A` is drawn at (0, 30) and `B` at (50, 30), each within 2 mm

#### Scenario: [drag.straight#stand] An Alt-dragged stand moves along its own facing
- **GIVEN** the unit of `drag.straight#unit-facing`, with nothing selected
- **WHEN** `B` is left-dragged with Alt and Shift held from its centre to the screen point over
  table point (150, 30) and released
- **THEN** exactly one `stand.move` for `B` is applied, `B` is at (150, 0) within 2 mm, and `A`
  is still at (0, 0)

## MODIFIED Requirements

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure mode, pressing the left mouse button on a stand without Alt and moving the
pointer SHALL drag the selected units (with Alt, see `drag.alt`). If the stand's unit was not
selected, it first becomes the only selected unit or, with Shift held, is added to them. The
units slide as one group so the table point grabbed stays under the pointer. Releasing applies
exactly one `units.move` naming every selected unit, with the offset rounded to whole mm.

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
