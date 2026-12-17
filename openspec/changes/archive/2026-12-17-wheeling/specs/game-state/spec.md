## ADDED Requirements

### Requirement: [state.wheel-frame] The rectangle a wheel turns about
For units that all face f (`state.unit-centre`), with F and R as in `state.slot-centre`, the
wheel frame SHALL be the rectangle around every footprint of their stands with sides along F
and R: left and right at the least and greatest extent along R, front and rear at the greatest
and least extent along F. Its front-left and front-right corners are the `left` and `right`
pivots, not rounded, and its width is the distance between them.

#### Scenario: [state.wheel-frame#regiment] Frame of a regiment with a short rear rank
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (-12.5, 12.5),
  (62.5, 12.5), (-12.5, -62.5) and (62.5, -62.5), and its width is 75 mm

#### Scenario: [state.wheel-frame#turned] Frame of a stand facing east
- **GIVEN** a one-stand unit whose rect base is 25 mm wide and 50 mm deep, at (0, 0) facing 900
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (25, 12.5),
  (25, -12.5), (-25, 12.5) and (-25, -12.5), and its width is 25 mm

#### Scenario: [state.wheel-frame#group] Frame of two units side by side
- **GIVEN** two close-order units with 3 files of 25 × 25 mm rect stands facing 0: `U1` of
  stands at (0, 0), (25, 0) and (50, 0), and `U2` of stands at (100, 0), (125, 0) and (150, 0)
- **WHEN** the wheel frame of both is computed
- **THEN** its front-left and front-right corners are (-12.5, 12.5) and (162.5, 12.5), and its
  width is 175 mm

#### Scenario: [state.wheel-frame#round] Frame of a skirmish unit
- **GIVEN** a skirmish unit of round 25 mm stands at (0, 0) and (100, 0), both facing 0
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (-12.5, 12.5),
  (112.5, 12.5), (-12.5, -12.5) and (112.5, -12.5)

### Requirement: [state.wheel-units] Wheeling units
`units.wheel` SHALL turn every listed unit together by `args.turn` tenths of a degree, positive
clockwise, about the `args.pivot` corner (`left` or `right`) of their wheel frame. Each stand's
facing turns by the same Δ; a close-order unit turns its first stand's centre
(`state.turn-point`) and lays the rest out from it, and a skirmish unit turns each stand's
centre. Listed stands never block each other; a wheel ends at the free step closest to the
target (`state.contact`).

#### Scenario: [state.wheel-units#right] A rank wheels about its right front corner
- **GIVEN** a close-order unit with 3 files of 25 × 25 mm rect stands `A`, `B` and `C` facing
  0, at (0, 0), (25, 0) and (50, 0)
- **WHEN** it is wheeled about its `right` pivot by 900
- **THEN** `A`, `B` and `C` are at (50, 75), (50, 50) and (50, 25), each facing 900

#### Scenario: [state.wheel-units#left] A rank wheels back about its left front corner
- **GIVEN** the rank of `state.wheel-units#right`
- **WHEN** it is wheeled about its `left` pivot by -900
- **THEN** `A`, `B` and `C` are at (0, 25), (0, 50) and (0, 75), each facing 2700

#### Scenario: [state.wheel-units#skirmish] A skirmish unit wheels as one
- **GIVEN** a skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (100, 0), both
  facing 0
- **WHEN** it is wheeled about its `left` pivot by 900
- **THEN** `A` is at (-25, 0) and `B` at (-25, -100), both facing 900

#### Scenario: [state.wheel-units#group] Two units wheel as one line
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`
- **WHEN** both are wheeled about their `right` pivot by 900
- **THEN** `U1`'s stands are at (150, 175), (150, 150) and (150, 125), and `U2`'s at (150, 75),
  (150, 50) and (150, 25), all facing 900

#### Scenario: [state.wheel-units#edge] A wheel stops at the table edge
- **GIVEN** a new game whose only stand is moved to (902, 0), touching the east edge
- **WHEN** its unit is wheeled about its `right` pivot by 1350
- **THEN** the command succeeds and the stand faces a value from 900 to 925 (its base meets the
  edge at 90°; the on-table limits are rounded), with its base on the table
  (`state.on-table`)

#### Scenario: [state.wheel-units#history] A wheel is one step of history
- **GIVEN** the rank of `state.wheel-units#right`, wheeled as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** `A`, `B` and `C` are back at (0, 0), (25, 0) and (50, 0) facing 0, then again at
  (50, 75), (50, 50) and (50, 25) facing 900

### Requirement: [state.wheel-errors] Why wheeling fails
`units.wheel` SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, `invalid-turn` for a turn that is not a whole number from -1800 to
1800, and `facings-differ` when the listed units do not all have the same facing
(`state.unit-centre`).

#### Scenario: [state.wheel-errors#codes] Invalid wheels change nothing
- **GIVEN** a new game, and a second one-stand unit `U2` whose 25 × 25 mm stand is at (200, 0)
  facing 900
- **WHEN** `units.wheel` about the `left` pivot is applied with an unknown unit ID and turn 100,
  with an empty list, with the new game's unit listed twice, with turn 1801, with turn 12.5,
  and with both units and turn 100
- **THEN** they return `unit-not-found`, `invalid-unit-list`, `invalid-unit-list`,
  `invalid-turn`, `invalid-turn` and `facings-differ` in turn, and both stands are unchanged

## MODIFIED Requirements

### Requirement: [state.unit-commands] The unit commands
The unit commands and their `args` SHALL be exactly: `unit.add` `{ unit, stands }`;
`units.move` `{ unitIds, by: { x, y } }`; `unit.rotate` `{ unitId, facing }`; `units.wheel`
`{ unitIds, pivot, turn }`; `units.remove` `{ unitIds }`; `unit.group` `{ unit }`;
`unit.ungroup` `{ unitId, units }` (`units` a list of `{ id, name }`); `unit.rename`
`{ unitId, name }`; `unit.formation` `{ unitId, formation, stagger? }`; and `unit.swap`
`{ unitId, a, b }`, shaped as `state.model` says.

#### Scenario: [state.unit-commands#json] The unit commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}`
  - `{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}`
  - `{"type":"unit.rotate","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","facing":450}}`
  - `{"type":"units.wheel","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"pivot":"right","turn":-450}}`
  - `{"type":"units.remove","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"]}}`
  - `{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"]}}}`
  - `{"type":"unit.ungroup","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","units":[{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Skinks 1"}]}}`
  - `{"type":"unit.rename","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","name":"Saurus"}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4}}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"stagger":3}}`
  - `{"type":"unit.swap","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","a":"V1StGXR8_Z5jdHi6B-myT","b":"Uakgb_J5m9g-0JDMbcJqL"}}`
- **THEN** each decodes successfully and encodes back to exactly the same text
