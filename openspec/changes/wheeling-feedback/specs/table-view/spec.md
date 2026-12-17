## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: [wheel.drag] Dragging a wheel handle wheels the selected units
**Reason**: Shift no longer snaps a wheel to 15° steps, and the scenario
`wheel.drag#precision` ("Tenths of a degree, or 15° with Shift") can't be retitled.
**Migration**: `wheel.swing` carries the same drag with new scenario IDs (`#right`, `#left`,
`#tenths`, `#group`); `wheel.snap` covers Shift. Tests named `[wheel.drag#…]` are renamed.
