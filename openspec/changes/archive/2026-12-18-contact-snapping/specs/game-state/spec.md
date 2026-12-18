# Spec Delta

## ADDED Requirements

### Requirement: [state.move-turn] A unit move may turn the units first
`units.move` MAY carry `turn` `{ about: { x, y }, by }`. Then every listed unit SHALL first
turn by `turn.by` tenths of a degree, positive clockwise, about the point `turn.about`, as
`units.wheel` turns units, and then move by `args.by` as `state.move-units` says, stepping back
toward the turned place (`state.contact`). If no step is on the table and free, nothing turns or
moves and the command still succeeds. Without `turn`, a move is as before.

#### Scenario: [state.move-turn#rank] A rank turns a quarter and moves
- **GIVEN** a close-order unit with 3 files of 25 × 25 mm rect stands `A`, `B` and `C` facing
  0, at (0, 0), (25, 0) and (50, 0)
- **WHEN** `units.move` is applied to it with `by` (0, 100) and `turn` about (25, 0) by 900
- **THEN** `A`, `B` and `C` are at (25, 125), (25, 100) and (25, 75), each facing 900

#### Scenario: [state.move-turn#skirmish] A skirmish unit turns as one
- **GIVEN** a skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (100, 0), both
  facing 0
- **WHEN** `units.move` is applied to it with `by` (0, 0) and `turn` about (50, 0) by 1800
- **THEN** `A` is at (100, 0) and `B` at (0, 0), both facing 1800

#### Scenario: [state.move-turn#contact] A turned unit stops short of a stand
- **GIVEN** a 6 × 4 ft table holding only a one-stand unit whose 25 × 25 mm rect stand `A` is
  at (0, 0) facing 0, and a round stand `B` 25 mm across at (100, 0)
- **WHEN** `units.move` is applied to `A`'s unit with `by` (100, 0) and `turn` about (0, 0) by
  900
- **THEN** `A` is centred at (75, 0) facing 900, touching `B`

#### Scenario: [state.move-turn#no-room] No free step: nothing turns
- **GIVEN** a 6 × 4 ft table holding only a one-stand unit whose 25 × 25 mm rect stand `A` is
  at (75, 0) facing 0, and a round stand `B` 25 mm across at (100, 0)
- **WHEN** `units.move` is applied to `A`'s unit with `by` (35, 0) and `turn` about (75, 0) by
  450 (turned, its corner reaches x 92.7, over `B`)
- **THEN** the command succeeds, and `A` is still centred at (75, 0) facing 0

#### Scenario: [state.move-turn#json] A turning move as JSON
- **WHEN**
  `{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":0,"y":30},"turn":{"about":{"x":0,"y":37},"by":30}}}`
  is decoded as a command and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [state.move-turn#history] A turning move is one step of history
- **GIVEN** the rank of `state.move-turn#rank`, moved as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** `A`, `B` and `C` are back at (0, 0), (25, 0) and (50, 0) facing 0, then again at
  (25, 125), (25, 100) and (25, 75) facing 900

### Requirement: [state.move-turn-errors] Why a turning move fails
A `units.move` whose `turn.by` is not a whole number from -1800 to 1800 SHALL fail with
`invalid-turn`, and one whose `turn.about` is not two multiples of 0.1 mm (`state.integers`)
with `invalid-position`. Its other errors are those of `state.move-units`.

#### Scenario: [state.move-turn-errors#codes] Invalid turns change nothing
- **GIVEN** a new game
- **WHEN** `units.move` of its unit by (10, 0) is applied with `turn` about (0, 0) by 1801, by
  12.5, and about (0.05, 0) by 100
- **THEN** they return `invalid-turn`, `invalid-turn` and `invalid-position` in turn, and the
  stand is still at (0, 0) facing 0

## MODIFIED Requirements

### Requirement: [state.unit-commands] The unit commands
The unit commands and their `args` SHALL be exactly: `unit.add` `{ unit, stands }`;
`units.move` `{ unitIds, by: { x, y }, turn? }`; `unit.rotate` `{ unitId, facing }`; `units.wheel`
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
