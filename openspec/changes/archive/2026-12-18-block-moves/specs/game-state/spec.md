## ADDED Requirements

### Requirement: [state.turn-units] Turning units together about their centre
`units.turn` SHALL turn every listed unit together by `args.turn` tenths of a degree, positive
clockwise, about the centre of their wheel frame (`state.wheel-frame`): the mean of its four
corners, not rounded. Stands turn as in `units.wheel` (`state.wheel-units`): listed stands
never block each other, and a turn ends at the free step closest to the target
(`state.contact`).

#### Scenario: [state.turn-units#group] Two units side by side turn a quarter
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group` (frame centre (75, 0))
- **WHEN** both are turned by 900
- **THEN** `U1`'s stands are at (75, 75), (75, 50) and (75, 25), and `U2`'s at (75, -25),
  (75, -50) and (75, -75), all facing 900

#### Scenario: [state.turn-units#half] A half turn swaps the line in place
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`
- **WHEN** both are turned by 1800
- **THEN** `U1`'s stands are at (150, 0), (125, 0) and (100, 0), and `U2`'s at (50, 0),
  (25, 0) and (0, 0), all facing 1800

#### Scenario: [state.turn-units#column] A column of two ranks turns left
- **GIVEN** two close-order units with 3 files of 25 × 25 mm rect stands facing 0: `U1` of
  stands at (0, 0), (25, 0) and (50, 0), and `U3` of stands at (0, -25), (25, -25) and
  (50, -25) (frame centre (25, -12.5))
- **WHEN** both are turned by -900
- **THEN** `U1`'s stands are at (12.5, -37.5), (12.5, -12.5) and (12.5, 12.5), and `U3`'s at
  (37.5, -37.5), (37.5, -12.5) and (37.5, 12.5), all facing 2700

#### Scenario: [state.turn-units#contact] Stopped by another unit
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`, and a one-stand unit whose
  round 25 mm stand is at (75, 40)
- **WHEN** `U1` and `U2` are turned by 900
- **THEN** the command succeeds, `U1` and `U2` face the same value from 1 to 899, and none of
  their stands overlaps the round stand

#### Scenario: [state.turn-units#history] A turn is one step of history
- **GIVEN** the units of `state.turn-units#group`, turned as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** the stands are back at (0, 0), (25, 0), (50, 0), (100, 0), (125, 0) and (150, 0)
  facing 0, then again where `state.turn-units#group` puts them

### Requirement: [state.turn-units-errors] Why turning units fails
`units.turn` SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, `invalid-turn` for a turn that is not a whole number from -1800 to
1800, and `facings-differ` when the listed units do not all have the same facing
(`state.unit-centre`). A failure changes nothing.

#### Scenario: [state.turn-units-errors#codes] Invalid turns change nothing
- **GIVEN** a new game, and a second one-stand unit `U2` whose 25 × 25 mm stand is at (200, 0)
  facing 900
- **WHEN** `units.turn` is applied with an unknown unit ID and turn 100, with an empty list,
  with the new game's unit listed twice, with turn 1801, with turn 12.5, and with both units
  and turn 100
- **THEN** they return `unit-not-found`, `invalid-unit-list`, `invalid-unit-list`,
  `invalid-turn`, `invalid-turn` and `facings-differ` in turn, and both stands are unchanged

## MODIFIED Requirements

### Requirement: [state.unit-commands] The unit commands
The unit commands and their `args` SHALL be: `unit.add` `{ unit, stands }`; `units.move`
`{ unitIds, by: { x, y }, turn? }`; `unit.rotate` `{ unitId, facing }`; `units.wheel`
`{ unitIds, pivot, turn }`; `units.turn` `{ unitIds, turn }`; `units.remove` `{ unitIds }`;
`unit.group` `{ unit }`; `unit.ungroup` `{ unitId, units: [{ id, name }] }`; `unit.rename`
`{ unitId, name }`; `unit.formation` `{ unitId, formation, stagger? }`; and `unit.swap`
`{ unitId, a, b }`, shaped per `state.model`.

#### Scenario: [state.unit-commands#json] The unit commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}`
  - `{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}`
  - `{"type":"unit.rotate","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","facing":450}}`
  - `{"type":"units.wheel","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"pivot":"right","turn":-450}}`
  - `{"type":"units.turn","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5","Uakgb_J5m9g-0JDMbcJqL"],"turn":150}}`
  - `{"type":"units.remove","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"]}}`
  - `{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"]}}}`
  - `{"type":"unit.ungroup","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","units":[{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Skinks 1"}]}}`
  - `{"type":"unit.rename","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","name":"Saurus"}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4}}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"stagger":3}}`
  - `{"type":"unit.swap","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","a":"V1StGXR8_Z5jdHi6B-myT","b":"Uakgb_J5m9g-0JDMbcJqL"}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

### Requirement: [state.turn-aligned] Turned and wheeled units stay aligned
After `unit.rotate`, `units.wheel` or `units.turn`, each close-order unit's first stand and
every skirmish stand SHALL lie within 0.05 mm per axis of its exact turned centre
(`state.turn-point` before rounding), and every other close-order stand within 0.05 mm per axis
of its exact centre laid out from the first stand (`state.slot-centre` before rounding).
Neighbours in a regiment are then in line to within 0.1 mm per axis, however often it is turned.

#### Scenario: [state.turn-aligned#wheel] A rank wheeled 30° keeps tenths
- **GIVEN** the rank of `state.wheel-units#right`
- **WHEN** it is wheeled about its `right` pivot by 300
- **THEN** `A`, `B` and `C` are at (2.1, 32.9), (23.8, 20.4) and (45.4, 7.9), each facing 300
  (`B` and `C` are 25 mm and 50 mm from `A` along R = (0.866, -0.5), to within 0.05 mm)

#### Scenario: [state.turn-aligned#sweep] Every turn leaves the regiment in line
- **GIVEN** a close-order unit with 5 files of ten 25 × 25 mm rect stands facing 0: `S1` to `S5`
  at (0, 0), (25, 0), (50, 0), (75, 0) and (100, 0), and `S6` to `S10` 25 mm behind them
- **WHEN**, each time from that start, it is wheeled about its `right` pivot by every turn from
  -1800 to 1800, turned with `units.turn` by every turn from -1800 to 1800, and turned with
  `unit.rotate` to every facing from 0 to 3599
- **THEN** after each, every stand's offset from its left neighbour is 25 mm along R, and from
  the stand in front of it 25 mm along -F, each within 0.1 mm per axis

#### Scenario: [state.turn-aligned#repeat] Wheeling again and again doesn't drift
- **GIVEN** the unit of `state.turn-aligned#sweep`
- **WHEN** it is wheeled about its `left` pivot by 77, 36 times in a row
- **THEN** after every wheel its stands are in line as `state.turn-aligned#sweep` says, and
  after the last one they all face 2772
