## ADDED Requirements

### Requirement: [wheel.handles] Selected units show a wheel handle behind each rear corner
When the rotate handle's conditions hold apart from the selection (`rotate.handle`) and exactly
one unit is selected, or several units that all face the same way (`state.unit-centre`), a
wheel handle SHALL be drawn behind each rear corner of their wheel frame (`state.wheel-frame`):
15 mm behind the corner along their facing and 15 mm out to its side. A selection of stands,
or of units facing different ways, shows no wheel handle.

#### Scenario: [wheel.handles#stand] Handles of a one-stand unit
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** wheel handles are drawn centred at (-27.5, -27.5) and (27.5, -27.5), and the rotate
  handle at (0, -27.5), each within 0.5 mm

#### Scenario: [wheel.handles#regiment] Handles of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is clicked
- **THEN** wheel handles are drawn centred at (-27.5, -77.5) and (77.5, -77.5) within 0.5 mm

#### Scenario: [wheel.handles#group] Two handles for a line of units
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`
- **WHEN** a stand of `U1` is clicked, and then a stand of `U2` is Shift+clicked
- **THEN** exactly two wheel handles are drawn, centred at (-27.5, -27.5) and (177.5, -27.5)
  within 0.5 mm, and no rotate handle is drawn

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

### Requirement: [wheel.drag] Dragging a wheel handle wheels the selected units
Left-dragging a wheel handle SHALL wheel the selected units about the opposite front corner:
the rear-left handle about the `right` pivot and the rear-right one about the `left`
(`state.wheel-units`). The turn is the angle at the pivot from the pointer's table point at the
press to its table point now, positive clockwise, from -180° to 180°, to the nearest 0.1°, or
15° with Shift held, read live. The units are drawn as `units.wheel` would leave them.

#### Scenario: [wheel.drag#right] Wheeling right
- **GIVEN** the default view of a game holding only the rank of `state.wheel-units#right`,
  selected
- **WHEN** the wheel handle at (-27.5, -27.5) is left-dragged to the screen point over table
  point (22.5, 102.5) and released
- **THEN** exactly one `units.wheel` is applied, with pivot `right` and turn 900
- **AND** `A`, `B` and `C` are at (50, 75), (50, 50) and (50, 25), each facing 900

#### Scenario: [wheel.drag#left] Wheeling back with the other handle
- **GIVEN** the default view of a game holding only the rank of `state.wheel-units#right`,
  selected
- **WHEN** the wheel handle at (77.5, -27.5) is left-dragged to the screen point over table
  point (27.5, 102.5) and released
- **THEN** exactly one `units.wheel` is applied, with pivot `left` and turn -900
- **AND** `A`, `B` and `C` are at (0, 25), (0, 50) and (0, 75), each facing 2700

#### Scenario: [wheel.drag#precision] Tenths of a degree, or 15° with Shift
- **GIVEN** the game of `wheel.drag#right`, with the wheel handle at (-27.5, -27.5) being
  dragged
- **WHEN** the pointer is over table point (-27.5, 112.5) (a turn of 71.98°), first without and
  then with Shift held
- **THEN** the stands are drawn facing 720, and then 750
- **AND** the game state's facings are still 0 and no command has been applied

#### Scenario: [wheel.drag#group] A line of units wheels as one
- **GIVEN** the default view of a game holding only the units `U1` and `U2` of
  `state.wheel-frame#group`, both selected
- **WHEN** the wheel handle at (-27.5, -27.5) is left-dragged to the screen point over table
  point (122.5, 202.5) and released
- **THEN** exactly one `units.wheel` naming both units is applied, with pivot `right` and turn
  900
- **AND** the stands are where `state.wheel-units#group` puts them

### Requirement: [wheel.release] Releasing or cancelling a wheel
Releasing a wheel handle SHALL apply exactly one `units.wheel` with the drawn turn; a release
with no turn, or Escape, applies none, and Escape restores the units as they were and keeps the
selection. The cursor is `grab` over a wheel handle and `grabbing` while wheeling.

#### Scenario: [wheel.release#escape] Escape cancels a wheel
- **GIVEN** the drag of `wheel.drag#right` before release
- **WHEN** Escape is pressed, then the button is released
- **THEN** `A`, `B` and `C` are drawn at (0, 0), (25, 0) and (50, 0) facing 0, no command has
  been applied, and the unit is still selected

#### Scenario: [wheel.release#still] A press without a turn applies nothing
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the wheel handle at (-27.5, -27.5) is pressed and released without the pointer moving
- **THEN** no command is applied

#### Scenario: [wheel.release#cursor] Cursor over and on a wheel handle
- **GIVEN** a new game in the default view with its unit selected
- **WHEN** the pointer moves over the wheel handle at (27.5, -27.5), presses the left button and
  moves, then releases over empty table
- **THEN** the cursor is `grab`, then `grabbing`, then `default`

### Requirement: [wheel.feedback] A wheel shows how far it went
While wheeling, each wheeled stand SHALL have a ghost at its start (`drag.ghost`), the dragged
handle is drawn where the wheel leaves it and no other handle is drawn, an arc centred on the
pivot runs from the travelling front corner's start to its drawn place, and a wheel label
anchored at that drawn corner reads the arc's length: the frame's width × the drawn turn in
radians, in the chosen units (`measure.format`). All of them disappear on release and Escape.

#### Scenario: [wheel.feedback#label] Distance wheeled in inches
- **GIVEN** the drag of `wheel.drag#right` before release, units Inches
- **WHEN** the pointer is still held over table point (22.5, 102.5)
- **THEN** ghosts are drawn centred at (0, 0), (25, 0) and (50, 0) within 0.5 mm
- **AND** an arc centred at (62.5, 12.5) with radius 75 mm runs from (-12.5, 12.5) to
  (62.5, 87.5), each end within 1 mm
- **AND** the wheel label reads `4.6"` (117.8 mm) and is anchored at (62.5, 87.5) within 1 mm
- **AND** only the dragged handle is drawn, centred at (22.5, 102.5) within 1 mm

#### Scenario: [wheel.feedback#centimetres] Wheeling back, in centimetres
- **GIVEN** the drag of `wheel.drag#left` before release, units Centimetres
- **WHEN** the pointer is still held over table point (27.5, 102.5)
- **THEN** the wheel label reads `11.8 cm` and is anchored at (-12.5, 87.5) within 1 mm

#### Scenario: [wheel.feedback#group] The whole line's width counts
- **GIVEN** the drag of `wheel.drag#group` before release, units Inches
- **WHEN** the pointer is still held over table point (122.5, 202.5)
- **THEN** six ghosts are drawn and the wheel label reads `10.8"` (274.9 mm)

#### Scenario: [wheel.feedback#edge] A wheel stopped by the table edge reads short
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (902, 0) facing 0,
  its unit selected, units Inches
- **WHEN** the wheel handle at (874.5, -27.5) is left-dragged to the screen point over table
  point (914.5, 112.5) (a turn of 135°) and the button is still held
- **THEN** the stand is drawn facing a value from 900 to 925, and the wheel label reads `1.5"`
  or `1.6"`, not `2.3"`

#### Scenario: [wheel.feedback#ends] Release and Escape remove the feedback
- **GIVEN** the drag of `wheel.drag#right` before release, and separately the same drag again
- **WHEN** the button is released the first time, and Escape is pressed the second time
- **THEN** each time no ghost, arc or wheel label is shown afterwards, and both wheel handles
  are drawn behind the unit's rear corners again

## MODIFIED Requirements

### Requirement: [rotate.handle] A selected stand shows a rotate handle
With no drag, turn or wheel in progress and measure and terrain modes off, a rotate handle SHALL
be drawn on the table when exactly one unit is selected, or exactly one stand not held in close
order. For a unit, it is behind the unit on the line from its centre (`state.unit-centre`)
against its facing, 15 mm beyond the farthest point of its footprints that way. For a stand, it
is on the line from its centre against its facing, 15 mm beyond its rear. Otherwise no handle
is drawn.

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
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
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
