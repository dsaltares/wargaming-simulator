## ADDED Requirements

### Requirement: [state.reform] Reforming a unit about its centre
`unit.reform` `{ unitId, formation, face, stagger? }` SHALL set a unit's formation and lay its
stands out again, in `standIds` order, about its centre C (`state.unit-centre`), at its facing
turned by `face`: `front` 0, `right` 900, `back` 1800 or `left` 2700, modulo 3600. Into close
order, P₀ is where the new block's centre (`state.unit-centre`) is C, not rounded, and the
stands are laid out from it (`state.relayout`). The unit is then placed (`state.placement`).

#### Scenario: [state.reform#files] More files about the centre
- **GIVEN** the 7-stand regiment of `state.close-order#layout` (centre (25, -25))
- **WHEN** it is reformed into close order with 4 files, `face` `front`
- **THEN** `S1` to `S7` are at (-12.5, -12.5), (12.5, -12.5), (37.5, -12.5), (62.5, -12.5),
  (-12.5, -37.5), (12.5, -37.5) and (37.5, -37.5), all facing 0, and its centre is still
  (25, -25)

#### Scenario: [state.reform#line] One long rank
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** it is reformed into close order with 7 files, `face` `front`
- **THEN** `S1` to `S7` are at (-50, -25), (-25, -25), (0, -25), (25, -25), (50, -25),
  (75, -25) and (100, -25), all facing 0

#### Scenario: [state.reform#right] Facing right
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** it is reformed into close order with 3 files, `face` `right`
- **THEN** `S1` to `S7` are at (50, 0), (50, -25), (50, -50), (25, 0), (25, -25), (25, -50)
  and (0, 0), all facing 900: the front rank faces east along x = 50

#### Scenario: [state.reform#back] Facing about
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** it is reformed into close order with 3 files, `face` `back`
- **THEN** `S1` to `S7` are at (50, -50), (25, -50), (0, -50), (50, -25), (25, -25), (0, -25)
  and (50, 0), all facing 1800

#### Scenario: [state.reform#left] Facing left
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** it is reformed into close order with 3 files, `face` `left`
- **THEN** `S1` to `S7` are at (0, -50), (0, -25), (0, 0), (25, -50), (25, -25), (25, 0) and
  (50, -50), all facing 2700

#### Scenario: [state.reform#from-skirmish] A skirmish unit forms up about its centre
- **GIVEN** a skirmish unit of 25 × 25 mm rect stands `A` at (0, 0) facing 0 and `B` at
  (60, 40) facing 900 (centre (30, 20), facing 0)
- **WHEN** it is reformed into close order with 2 files, `face` `front`
- **THEN** `A` is at (17.5, 20) and `B` at (42.5, 20), both facing 0

#### Scenario: [state.reform#mixed] A monster keeps its block
- **GIVEN** the unit of `state.packing#monster` (centre (20, -20))
- **WHEN** it is reformed into close order with 4 files, `face` `front`
- **THEN** `A`, `M`, `B`, `C` and `D` are at (-10, -10), (20, -20), (50, -10), (-10, -30) and
  (50, -30)

#### Scenario: [state.reform#nudged] A reform that lands on another unit moves aside
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, and a one-stand unit whose
  25 × 25 mm rect stand `X` is at (-70, -25) facing 0
- **WHEN** the regiment is reformed into close order with 7 files, `face` `front`
- **THEN** `S1` to `S7` are at (-45, -25), (-20, -25), (5, -25), (30, -25), (55, -25),
  (80, -25) and (105, -25), and `X` has not moved

#### Scenario: [state.reform#history] A reform is one step of history
- **GIVEN** the regiment of `state.reform#right`, reformed as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** the stands are back where `state.close-order#layout` puts them facing 0, then again
  where `state.reform#right` puts them

### Requirement: [state.reform-skirmish] Reforming into skirmish
Into skirmish with `stagger`, `unit.reform` SHALL lay the stands out staggered with `stagger`
files (`state.stagger`) centred on the unit's centre at the new facing
(`state.stagger-place`), then place the unit (`state.placement`). Without `stagger` no stand
moves: only the formation changes.

#### Scenario: [state.reform-skirmish#to-skirmish] A regiment spreads out
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** it is reformed into skirmish with `chain` 25, `spread` 229, `stagger` 3 and `face`
  `front`
- **THEN** its stands are where `state.set-formation#stagger` puts them, and it is a skirmish
  unit

#### Scenario: [state.reform-skirmish#redress] A skirmish unit is redressed facing right
- **GIVEN** the skirmish unit of `state.coherency#in` (centre (40, 0), facing 0)
- **WHEN** it is reformed into skirmish with `chain` 25, `spread` 229, `stagger` 1 and `face`
  `right`
- **THEN** its stands are at (61.3, 0), (29.3, 18.5) and (29.3, -18.5), all facing 900

#### Scenario: [state.reform-skirmish#stay] Changing coherency moves nothing
- **GIVEN** the skirmish unit of `state.coherency#in`
- **WHEN** it is reformed into skirmish with `chain` 25 and `spread` 254, `face` `front`,
  without `stagger`
- **THEN** no stand has moved and the unit's `spread` is 254

### Requirement: [state.reform-errors] Why reforming fails
`unit.reform` SHALL fail, changing nothing, with `unit-not-found`; `invalid-formation` where
`unit.formation` fails with it (`state.set-formation`), and for a `face` other than `front`
into skirmish without `stagger`; `base-misfit` (`state.slot-span`); and `no-room`
(`state.placement`). A `face` that is not one of the four fails to decode with `invalid-shape`
at `args.face`, and `stagger` as `state.stagger-arg` says.

#### Scenario: [state.reform-errors#codes] Invalid reforms change nothing
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `unit.reform` is applied with an unknown unit ID; to close order with 3 files and
  `stagger` 3; and to skirmish with `chain` 25, `spread` 229 and `face` `left` without
  `stagger`
- **THEN** they return `unit-not-found`, `invalid-formation` and `invalid-formation` in turn,
  and no stand has moved

#### Scenario: [state.reform-errors#misfit] A monster wider than the files
- **GIVEN** the unit of `state.packing#monster`
- **WHEN** it is reformed into close order with 1 file, `face` `front`
- **THEN** it returns the error code `base-misfit` and nothing changes

#### Scenario: [state.reform-errors#no-room] No room to face left
- **GIVEN** a 6 × 4 ft table holding a stand `X` with a rect base 1829 mm wide and 1171 mm deep
  at (0, -24), and a close-order unit with 2 files of 25 × 25 mm rect stands `A` at (0, 585)
  and `B` at (25, 585), facing 0 (a strip 48 mm deep is free along the north edge)
- **WHEN** the unit is reformed into close order with 2 files, `face` `left`
- **THEN** it returns the error code `no-room` and nothing changes

#### Scenario: [state.reform-errors#face] An unknown face
- **WHEN** the `unit.reform` command of `state.unit-commands#reform-json` with `face` `left`
  is decoded with `face` `up`
- **THEN** it fails with the error code `invalid-shape` and the path `args.face`

## MODIFIED Requirements

### Requirement: [state.unit-commands] The unit commands
The unit commands SHALL be `unit.add` `{ unit, stands }`, `units.move` `{ unitIds, by, turn? }`,
`unit.rotate` `{ unitId, facing }`, `units.wheel` `{ unitIds, pivot, turn }`, `units.turn`
`{ unitIds, turn }`, `units.remove` `{ unitIds }`, `unit.group` `{ unit }`, `unit.ungroup`
`{ unitId, units }`, `unit.rename` `{ unitId, name }`, `unit.formation`
`{ unitId, formation, stagger? }`, `unit.reform` (`state.reform`) and `unit.swap`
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

#### Scenario: [state.unit-commands#reform-json] The reform command as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.reform","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4},"face":"left"}}`
  - `{"type":"unit.reform","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"face":"front","stagger":3}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

### Requirement: [state.placement] A new block that lands on others moves aside
If a stand of a unit placed by `unit.group`, `unit.formation`, `unit.reform`, `unit.swap` or
the app's `unit.add` would be off the table or overlap another unit's stand, the whole unit
SHALL move, keeping its layout and facings, by the first free offset on a 5 mm grid: rings of
growing Chebyshev distance (0, 5, 10 mm, …), each nearest first by straight-line distance,
ties to the lower y, then the lower x. If none is free, the command fails with `no-room`,
changing nothing.

#### Scenario: [state.placement#no-room] No room for the block
- **GIVEN** a 6 × 4 ft table holding only a stand `X` with a rect base 1829 mm wide and 1171 mm
  deep at (0, -24), and 25 × 25 mm rect stands `A` at (0, 585) and `B` at (100, 585), all
  facing 0 (a strip 48 mm deep is free along the north edge)
- **WHEN** `A` and `B` are grouped as a close-order unit with 1 file
- **THEN** it returns the error code `no-room` and nothing changes

