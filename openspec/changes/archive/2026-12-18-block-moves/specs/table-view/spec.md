## ADDED Requirements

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

## MODIFIED Requirements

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

