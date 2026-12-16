# game-state delta

## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL be an object with exactly three fields, in this order: `table`,
`{ width, depth }`, both greater than 0; `stands`, a list of `{ id, base, position: { x, y },
facing }`, with `base` as `state.bases` describes and `facing` in tenths of a degree, 0–3599
(0 north, 900 east); and `units`, a list of units (`state.unit-shape`). Every number is an
integer (`state.integers`). Decoding text that breaks a rule fails with `invalid-shape` at the
path of the offending field.

#### Scenario: [state.model#example] Default game as JSON
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT` and whose unit ID is
  `U1nitXq8_Pw3rTz-k7Ld5`
- **WHEN** it is encoded as JSON
- **THEN** the text is exactly
  `{"table":{"width":1829,"depth":1219},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}]}`

#### Scenario: [state.model#extra-field] Unknown fields are rejected
- **WHEN** the default-game JSON with an added top-level field `"turn": 1` is decoded as a game
  state
- **THEN** it fails with the error code `invalid-shape` and the path `turn`

#### Scenario: [state.model#unknown-shape] Unknown base shape
- **WHEN** the default-game JSON with the stand's base replaced by
  `{"shape":"hex","width":25}` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.base.shape`

#### Scenario: [state.model#facing-range] Facing outside 0–3599
- **WHEN** the default-game JSON with the stand's `"facing": 3600` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.facing`

#### Scenario: [state.model#duplicate-id] Stand IDs are distinct
- **WHEN** a game state whose two stands both have the ID `AAAAAAAAAAAAAAAAAAAAA`, each listed
  by its own unit, is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `stands.1.id`

### Requirement: [state.initial] A new game has a 6 × 4 ft table and one stand
A new game SHALL have a table 1829 mm wide and 1219 mm deep (6 × 4 ft to the nearest mm),
exactly one stand with a square base 25 mm × 25 mm, its centre at (0, 0) and facing 0° (toward
north), and exactly one unit holding that stand: named "Unit 1", in skirmish formation with
`chain` 25 and `spread` 229. The stand and the unit get new IDs (`state.ids`).

#### Scenario: [state.initial#default] Default game
- **WHEN** a new game is created
- **THEN** the table is 1829 mm × 1219 mm
- **AND** there is exactly one stand: 25 mm × 25 mm, centred at (0, 0), facing 0°

#### Scenario: [state.initial#unit] The new game's unit
- **WHEN** a new game is created
- **THEN** there is exactly one unit, named "Unit 1", with the formation
  `{ type: "skirmish", chain: 25, spread: 229 }` and the stand as its only stand
- **AND** its ID matches `^[A-Za-z0-9_-]{21}$` and differs from the stand's

### Requirement: [state.command-model] A command is a type and typed arguments
A command SHALL be an object with exactly two fields: `type`, a string `<entity>.<verb>` naming
the command, and `args`, an object whose exact shape is fixed by `type`. The stand commands and
their `args` are exactly: `stand.move` `{ standId, to: { x, y } }`; `stand.rotate`
`{ standId, facing }`; `stands.move` `{ standIds, by: { x, y } }`; and `stands.remove`
`{ standIds }`. The unit commands are those of `state.unit-commands`; there are no others.

#### Scenario: [state.command-model#example] A move command as JSON
- **WHEN** a command moving the stand `V1StGXR8_Z5jdHi6B-myT` to (300, -200) is encoded as JSON
- **THEN** the text is exactly
  `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}`

#### Scenario: [state.command-model#args-by-type] Arguments must match the type
- **WHEN** `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}` is decoded as a
  command
- **THEN** it fails with the error code `invalid-shape` and the path `args.to`

#### Scenario: [state.command-model#new-types] The new commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"stand.rotate","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","facing":450}}`
  - `{"type":"stands.move","args":{"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"],"by":{"x":10,"y":-5}}}`
  - `{"type":"stands.remove","args":{"standIds":["Uakgb_J5m9g-0JDMbcJqL"]}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [state.command-model#rotate-args] Rotate needs a facing
- **WHEN** `{"type":"stand.rotate","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}` is decoded as
  a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.facing`

### Requirement: [state.overlap] Bases may touch but not overlap
Two bases SHALL overlap when their footprints share area, judged with a tolerance of 0.1 mm:
footprints that touch or are apart never overlap, and footprints that cross by more than 0.1
mm always do. In between the result may be either, but is the same in every browser. A stand
never overlaps itself. Stands of one close-order unit are never judged against each other;
all other pairs are.

#### Scenario: [state.overlap#rects] Square bases side by side
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0)
- **WHEN** a one-stand unit whose stand has a 25 × 25 mm rect base is added at (25, 0), and,
  separately, at (24, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#rounds] Round bases
- **GIVEN** a 6 × 4 ft table holding only stand `A` (round base, 25 mm across) at (0, 0)
- **WHEN** a one-stand unit whose stand has a round 25 mm base is added at (0, 25), and,
  separately, at (0, 24)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#rotated-rect] A square turned 45°
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0) facing
  450 (its corner 17.68 mm east of its centre)
- **WHEN** a one-stand unit whose stand has a round 25 mm base is added at (31, 0), and,
  separately, at (29, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#oval] An oval facing east
- **GIVEN** a 6 × 4 ft table holding only stand `A` (oval base 35 mm wide, 60 mm deep) at
  (0, 0) facing 900
- **WHEN** a one-stand unit whose stand has a round 25 mm base is added at (43, 0), and,
  separately, at (41, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#same-skirmish] Stands of one skirmish unit
- **GIVEN** a 6 × 4 ft table holding only a skirmish unit of stands `A` (round base, 25 mm
  across) at (0, 0) and `B` (round base, 25 mm across) at (50, 0)
- **WHEN** `B` is moved to (24, 0)
- **THEN** `B` is centred at (25, 0), touching `A`

### Requirement: [state.move-stand] Moving a stand keeps its base on the table
The `stand.move` command SHALL place the stand's centre at `args.to`, clamped per axis to the
stand's on-table limits at its facing (`state.on-table`). The stand may pass over other stands
on the way; if its base would overlap one where it ends, it SHALL end short of it
(`state.contact`). Its facing never changes. A stand held in close order (`state.close-order`)
SHALL fail with `stand-in-close-order`.

#### Scenario: [state.move-stand#inside] Move within the table
- **GIVEN** a new game
- **WHEN** its stand is moved to (300, -200)
- **THEN** the stand is centred at (300, -200)

#### Scenario: [state.move-stand#clamp-east] Past the east edge
- **GIVEN** a new game
- **WHEN** its stand is moved to (2000, 100)
- **THEN** the stand is centred at (902, 100)

#### Scenario: [state.move-stand#clamp-corner] Past the south-west corner
- **GIVEN** a new game
- **WHEN** its stand is moved to (-5000, -5000)
- **THEN** the stand is centred at (-902, -597)

#### Scenario: [state.move-stand#edge-exact] Exactly at the limit
- **GIVEN** a new game
- **WHEN** its stand is moved to (902, 597)
- **THEN** the stand is centred at (902, 597)

#### Scenario: [state.move-stand#jump] A free target is reached past other stands
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (200, 0)
- **THEN** `A` is centred at (200, 0) and `B` is still at (100, 0)

#### Scenario: [state.move-stand#through] Ending against the stand at the target
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `B`
  (round base, 25 mm across) at (100, 0) and `C` (round base, 25 mm across) at (200, 0)
- **WHEN** `A` is moved to (200, 0)
- **THEN** `A` is centred at (175, 0), touching `C`, having passed over `B`

#### Scenario: [state.move-stand#contact] A blocked target stops at contact
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (100, 0)
- **THEN** `A` is centred at (75, 0), touching `B`, and `B` is still at (100, 0)

#### Scenario: [state.move-stand#clamp-then-contact] Clamped target that is blocked
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (895, 0)
- **WHEN** `A` is moved to (2000, 0)
- **THEN** `A` is centred at (870, 0), touching `B`

#### Scenario: [state.move-stand#close-order] A stand of a regiment can't move alone
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is moved to (300, 0)
- **THEN** it returns the error code `stand-in-close-order` and no stand moves

#### Scenario: [state.move-stand#close-order-single] A one-stand close-order unit
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0), the only
  stand of a close-order unit with 1 file
- **WHEN** `A` is moved to (300, 0)
- **THEN** `A` is centred at (300, 0)

### Requirement: [state.rotate-stand] Turning a stand
The `stand.rotate` command SHALL turn a stand about its centre to `args.facing`, passing
through any facings in between. If its base would then be off the table or overlap another
stand, it SHALL end at the free facing closest to the target (`state.contact`). The centre never
moves. It SHALL fail with `invalid-facing` for a facing that is not an integer from 0 to 3599,
`stand-not-found` for an unknown stand, and `stand-in-close-order` for a stand held in close
order.

#### Scenario: [state.rotate-stand#free] Free turn
- **GIVEN** a new game
- **WHEN** its stand is turned to facing 450
- **THEN** the stand faces 450 and is still centred at (0, 0)

#### Scenario: [state.rotate-stand#edge-clockwise] Stopped by the table edge
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (902, 0) facing 0
- **WHEN** `A` is turned to facing 450
- **THEN** `A` faces 23 and is still centred at (902, 0)

#### Scenario: [state.rotate-stand#edge-counter] The shorter way is counter-clockwise
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (902, 0) facing 0
- **WHEN** `A` is turned to facing 3150
- **THEN** `A` faces 3577

#### Scenario: [state.rotate-stand#half-turn] A half turn passes through blocked facings
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (902, 0) facing 0
- **WHEN** `A` is turned to facing 1800 (facings 24 to 1776 would put it off the table)
- **THEN** `A` faces 1800

#### Scenario: [state.rotate-stand#contact] Stopped by another stand
- **GIVEN** a 6 × 4 ft table holding only stands `A` (rect base 40 mm wide, 20 mm deep) at
  (0, 0) facing 0, and `B` (round base, 20 mm across) at (0, 25)
- **WHEN** `A` is turned to facing 900
- **THEN** `A` faces a value from 368 to 372 (they touch at about 36.87°)
- **AND** `A` and `B` do not overlap

#### Scenario: [state.rotate-stand#through] Turning through another stand
- **GIVEN** a 6 × 4 ft table holding only stands `A` (rect base 40 mm wide, 20 mm deep) at
  (0, 0) facing 0, and `B` (round base, 20 mm across) at (0, 25)
- **WHEN** `A` is turned to facing 1800 (facings from about 369 to 1431 would overlap `B`)
- **THEN** `A` faces 1800

#### Scenario: [state.rotate-stand#invalid] Invalid facings
- **GIVEN** a new game
- **WHEN** its stand is turned to facing 3600, and, separately, to 45.5
- **THEN** each returns the error code `invalid-facing` and the stand still faces 0

#### Scenario: [state.rotate-stand#unknown] Unknown stand
- **GIVEN** a new game
- **WHEN** a `stand.rotate` command for stand `AAAAAAAAAAAAAAAAAAAAA` is applied
- **THEN** it returns the error code `stand-not-found`

#### Scenario: [state.rotate-stand#close-order] A stand of a regiment can't turn alone
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` is turned to facing 900
- **THEN** it returns the error code `stand-in-close-order` and every stand still faces 0

### Requirement: [state.move-group] Moving several stands as one group
The `stands.move` command SHALL move every listed stand by the offset `args.by`, keeping their
relative positions. Each axis of the offset is clamped so every listed stand stays within its
on-table limits. The group may pass over any stand; if a listed stand would end overlapping an
unlisted one, the group ends short of it (`state.contact`), stepping the offset back toward
(0, 0). Listed stands never block each other. A stand held in close order SHALL fail with
`stand-in-close-order`.

#### Scenario: [state.move-group#together] Two stands move together
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `B` are moved by (50, 20)
- **THEN** `A` is centred at (50, 20) and `B` at (150, 20)

#### Scenario: [state.move-group#clamp] The group stops together at the edge
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `B` are moved by (900, 0)
- **THEN** `A` is centred at (802, 0) and `B` at (902, 0)

#### Scenario: [state.move-group#contact] An unlisted stand stops the group
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `C`
  (25 × 25 mm rect base) at (0, 50) and `B` (round base, 25 mm across) at (100, 50)
- **WHEN** `A` and `C` are moved by (100, 0)
- **THEN** `A` is centred at (75, 0) and `C` at (75, 50), and `B` is still at (100, 50)

#### Scenario: [state.move-group#jump] A free offset is reached past other stands
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `C`
  (25 × 25 mm rect base) at (0, 50) and `B` (round base, 25 mm across) at (100, 50)
- **WHEN** `A` and `C` are moved by (200, 0)
- **THEN** `A` is centred at (200, 0) and `C` at (200, 50)

#### Scenario: [state.move-group#errors] Invalid groups change nothing
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** a `stands.move` by (10, 0) is applied with `standIds` [`A`, `C`], with [], with
  [`A`, `A`], and with `standIds` [`A`] but `by` (10.5, 0)
- **THEN** they return the error codes `stand-not-found`, `invalid-stand-list`,
  `invalid-stand-list` and `invalid-position` in turn, and no stand moves

#### Scenario: [state.move-group#close-order] Regiment stands can't move as loose stands
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` and `S2` are moved by (10, 0)
- **THEN** it returns the error code `stand-in-close-order` and no stand moves

### Requirement: [state.remove-stands] Removing stands
The `stands.remove` command SHALL remove every listed stand and keep the others in their
order. A removed stand leaves its unit; a close-order unit then refills its gaps
(`state.refill`), and a unit left with no stands is removed. It SHALL fail with
`stand-not-found` if a listed stand does not exist, and with `invalid-stand-list` for an empty
list or a repeated ID. A failure removes nothing.

#### Scenario: [state.remove-stands#remove] Remove two of three
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `B`
  (round base, 25 mm across) at (100, 0) and `C` (25 × 25 mm rect base) at (200, 0)
- **WHEN** `A` and `C` are removed
- **THEN** the game has exactly one stand, `B`, and exactly one unit, `B`'s

#### Scenario: [state.remove-stands#all] Remove every stand
- **GIVEN** a new game
- **WHEN** its stand is removed
- **THEN** the game has no stands and no units, and encoding it as JSON gives
  `{"table":{"width":1829,"depth":1219},"stands":[],"units":[]}`

#### Scenario: [state.remove-stands#unknown] One unknown stand
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `C` are removed
- **THEN** it returns the error code `stand-not-found` and the game still has `A` and `B`

#### Scenario: [state.remove-stands#refill] A gap in the front rank is filled from the rear
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S2` is removed
- **THEN** the unit's `standIds` are `S1`, `S7`, `S3`, `S4`, `S5`, `S6`
- **AND** `S7` is centred at (25, 0), and every other stand is where it was

#### Scenario: [state.remove-stands#refill-front-left] Losing the front-left stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` is removed
- **THEN** the unit's `standIds` are `S7`, `S2`, `S3`, `S4`, `S5`, `S6`, and `S7` is centred
  at (0, 0)

#### Scenario: [state.remove-stands#refill-rear] Losses in the rear ranks
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` and `S7` are removed
- **THEN** the unit's `standIds` are `S1`, `S2`, `S3`, `S4`, `S6`, and `S6` is centred at
  (25, -25)

#### Scenario: [state.remove-stands#skirmish] Skirmish stands stay where they are
- **GIVEN** a 6 × 4 ft table holding only a skirmish unit of round 25 mm stands `A` at (0, 0),
  `B` at (40, 0) and `C` at (80, 0)
- **WHEN** `A` is removed
- **THEN** the unit's `standIds` are `B`, `C`, still at (40, 0) and (80, 0)

## ADDED Requirements

### Requirement: [state.unit-shape] A unit has a name, a formation and stands
A unit SHALL be exactly `{ id, name, formation, standIds }`: `id` is an entity ID; `name` is 1
to 40 characters that neither start nor end with whitespace; `formation` is
`{ type: "close-order", files }`, with `files` from 1 to 100, or
`{ type: "skirmish", chain, spread }`, each from 1 to 3048 mm, with `spread` at least `chain`;
and `standIds` is a non-empty list of stand IDs, in the unit's order.

#### Scenario: [state.unit-shape#fields] Names and formations are checked
- **WHEN** the default-game JSON is decoded with, in turn, the unit's name `""`, its name
  `" Unit 1"`, its name 41 characters long, its formation `{"type":"close-order","files":0}`,
  and its formation `{"type":"skirmish","chain":50,"spread":40}`
- **THEN** each fails with the error code `invalid-shape`, at the paths `units.0.name`,
  `units.0.name`, `units.0.name`, `units.0.formation.files` and `units.0.formation.spread`

#### Scenario: [state.unit-shape#empty] A unit with no stands
- **WHEN** the default-game JSON with a second unit
  `{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Unit 2","formation":{"type":"close-order","files":1},"standIds":[]}`
  appended to `units` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `units.1.standIds`

### Requirement: [state.membership] Every stand belongs to exactly one unit
No two entities (stands or units) SHALL share an ID, and every stand SHALL be named by exactly
one unit's `standIds`. Decoding fails with `invalid-shape` at the later item's `id` for a
repeated ID, at `stands.<k>.id` for a stand in no unit, and at `units.<i>.standIds.<j>` for an
unknown or already-claimed stand. Where a scenario lists stands without naming units, each
stand is alone in its own skirmish unit with `chain` 25 and `spread` 229, in stand order.

#### Scenario: [state.membership#id-clash] A unit ID used by a stand
- **WHEN** the default-game JSON with the unit's ID replaced by `V1StGXR8_Z5jdHi6B-myT` (the
  stand's ID) is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `units.0.id`

#### Scenario: [state.membership#orphan] A stand outside every unit
- **WHEN** the default-game JSON with `"units":[]` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.id`

#### Scenario: [state.membership#two-units] A stand in two units
- **WHEN** the default-game JSON with a second unit
  `{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Unit 2","formation":{"type":"close-order","files":1},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}`
  appended to `units` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `units.1.standIds.0`

#### Scenario: [state.membership#unknown-stand] A unit naming no stand
- **WHEN** the default-game JSON with the unit's `standIds` replaced by
  `["V1StGXR8_Z5jdHi6B-myT","CCCCCCCCCCCCCCCCCCCCC"]` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `units.0.standIds.1`

### Requirement: [state.unit-commands] The unit commands
The unit commands and their `args` SHALL be exactly: `unit.add` `{ unit, stands }`;
`units.move` `{ unitIds, by: { x, y } }`; `unit.rotate` `{ unitId, facing }`; `units.remove`
`{ unitIds }`; `unit.group` `{ unit }`; `unit.ungroup` `{ unitId, units }`, with `units` a list
of `{ id, name }`; `unit.rename` `{ unitId, name }`; and `unit.formation`
`{ unitId, formation }`. Units, stands and formations are as `state.model` and
`state.unit-shape` describe.

#### Scenario: [state.unit-commands#json] The unit commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}`
  - `{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}`
  - `{"type":"unit.rotate","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","facing":450}}`
  - `{"type":"units.remove","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"]}}`
  - `{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"]}}}`
  - `{"type":"unit.ungroup","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","units":[{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Skinks 1"}]}}`
  - `{"type":"unit.rename","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","name":"Saurus"}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4}}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

### Requirement: [state.refill] A close-order unit refills gaps from the rear
When stands leave a close-order unit, the stands left SHALL keep their slots, with slot 0 where
it was. Then each empty slot, in slot order, is filled by the stand in the last occupied slot,
if that slot is later. The unit's `standIds` are then its stands in slot order, each at its
slot's centre (`state.slot-centre`).

#### Scenario: [state.refill#order] Gaps fill front to back
- **GIVEN** a close-order unit with 2 files of 25 × 25 mm rect stands `A` to `E` facing 0, with
  `A` at (0, 0)
- **WHEN** `A` and `C` leave it
- **THEN** its `standIds` are `E`, `B`, `D`, at (0, 0), (25, 0) and (0, -25)

### Requirement: [state.close-order] A close-order unit is a block of ranks and files
Every stand of a close-order unit SHALL have the same base and facing, and sit at its slot's
centre (`state.slot-centre`). Slots are numbered from 0 in `standIds` order: slot `i` is in
rank ⌊i / files⌋ (0 at the front) and file `i` mod `files` (0 leftmost, seen from behind), so a
short rear rank fills from the left. Two or more such stands are *held in close order*. Decoding fails with `invalid-shape` at `units.<i>.formation` for mixed bases, or at a
stray stand's `position` or `facing`.

#### Scenario: [state.close-order#layout] Seven stands in three files
- **GIVEN** a 6 × 4 ft table holding only a close-order unit with 3 files, whose `standIds` are
  `S1` to `S7`, each with a 25 × 25 mm rect base facing 0, with `S1` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `S1` to `S7` are at (0, 0), (25, 0), (50, 0), (0, -25), (25, -25), (50, -25) and
  (0, -50): the rear rank holds only `S7`, in the leftmost file

#### Scenario: [state.close-order#decode] Stands out of their slots don't decode
- **WHEN** a state holding the unit of `state.close-order#layout` as its only unit, but with
  `S2` (the stand at index 1) at (26, 0), is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `stands.1.position`

#### Scenario: [state.close-order#mixed-decode] Mixed bases don't decode
- **WHEN** a state holding only a close-order unit with 2 files of a 25 × 25 mm rect stand at
  (0, 0) and a 20 × 20 mm rect stand at (25, 0), both facing 0, is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `units.0.formation`

### Requirement: [state.slot-centre] Where a slot is
The slot width `w` and depth `d` SHALL be the base's width and depth (a round base's diameter
for both). With the unit's facing `f`, forward F = (sin f, cos f) and right
R = (cos f, −sin f) (`state.trig`), slot `i`'s centre SHALL be P₀ + file·w·R − rank·d·F,
rounded per axis with `Math.round`, −0 stored as 0, where P₀ is the centre of the stand in
slot 0.

#### Scenario: [state.slot-centre#east] Facing east
- **GIVEN** a close-order unit with 2 files of three 40 × 20 mm rect stands `A`, `B` and `C`
  facing 900, with `A` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `A`, `B` and `C` are at (0, 0), (0, -40) and (-20, 0)

#### Scenario: [state.slot-centre#rounded] Slots are rounded to whole mm
- **GIVEN** a close-order unit with 2 files of two 25 × 25 mm rect stands `A` and `B` facing
  450, with `A` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `B` is at (18, -18) (25·cos 45° = 17.68 mm, rounded)

### Requirement: [state.unit-centre] A unit has a centre and a facing
A close-order unit's centre SHALL be the centre of the rectangle covering its slots, not
rounded: P₀ + (n − 1)·w/2·R − (r − 1)·d/2·F, where `n` is the number of files in use (the
smaller of `files` and the number of stands), `r` the number of ranks (⌈stands / files⌉), and
P₀, `w`, `d`, F and R are as in `state.close-order`. Its facing is its stands' facing. A
skirmish unit's centre SHALL be the mean of its stands' centres, and its facing the facing of
the first stand in `standIds`.

#### Scenario: [state.unit-centre#close-order] Centre of a block with a short rear rank
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its centre is computed
- **THEN** it is (25, -25)

#### Scenario: [state.unit-centre#skirmish] Centre of a skirmish unit
- **GIVEN** a skirmish unit of stands at (0, 0) facing 900, (40, 0) facing 0 and (80, 30)
  facing 0
- **WHEN** its centre and facing are computed
- **THEN** its centre is (40, 10) and its facing is 900

### Requirement: [state.coherency] A skirmish unit is in or out of coherency
A skirmish unit SHALL be in coherency when it has one stand, or when every stand is at most
`chain` mm from at least one other stand of the unit and at most `spread` mm from every other
stand of the unit. Distances are between footprints (`state.distance`), and a distance within
0.01 mm of a limit counts as within it. A close-order unit is always in coherency. No command
enforces coherency: a command may leave a unit out of it.

#### Scenario: [state.coherency#in] A chain of stands
- **GIVEN** a skirmish unit with `chain` 25 and `spread` 229 of round 25 mm stands at (0, 0),
  (40, 0) and (80, 0)
- **WHEN** its coherency is computed
- **THEN** it is in coherency (each gap is 15 mm)

#### Scenario: [state.coherency#chain] A stand too far from the others
- **GIVEN** a skirmish unit with `chain` 25 and `spread` 229 of round 25 mm stands at (0, 0),
  (40, 0) and (120, 0)
- **WHEN** its coherency is computed
- **THEN** it is out of coherency (the third stand is 55 mm from its nearest)

#### Scenario: [state.coherency#spread] A chain that spreads too far
- **GIVEN** a skirmish unit with `chain` 25 and `spread` 100 of round 25 mm stands at (0, 0),
  (45, 0), (90, 0) and (135, 0)
- **WHEN** its coherency is computed
- **THEN** it is out of coherency (the end stands are 110 mm apart, though each gap is 20 mm)

#### Scenario: [state.coherency#single] One stand
- **GIVEN** a new game
- **WHEN** its unit's coherency is computed
- **THEN** it is in coherency

#### Scenario: [state.coherency#not-enforced] Moving out of coherency is allowed
- **GIVEN** the skirmish unit of `state.coherency#in`
- **WHEN** its third stand is moved to (300, 0)
- **THEN** the stand is centred at (300, 0) and the unit is out of coherency

### Requirement: [state.add-unit] Adding a unit
The `unit.add` command SHALL append `args.stands`, in order, to the stands list and
`args.unit` to the units list. `args.stands` lists exactly the stands the unit's `standIds`
name, in that order. A close-order unit's stands must already sit in their slots
(`state.close-order`), and no new stand may be off the table or overlap a stand
(`state.overlap`). A failure adds nothing, with a code from `state.add-unit-errors`.

#### Scenario: [state.add-unit#regiment] Add a regiment
- **GIVEN** a new game
- **WHEN** a close-order unit "Spearmen" with 2 files is added with three 20 × 20 mm rect
  stands facing 0 at (100, 100), (120, 100) and (100, 80)
- **THEN** the game has four stands and two units, the new unit second, with exactly that name,
  formation and stands

### Requirement: [state.add-unit-errors] Why adding a unit fails
`unit.add` SHALL fail with `invalid-stand-list` when `args.stands` doesn't match `standIds`;
`duplicate-id` for an ID already in the game or repeated; `invalid-name` or
`invalid-formation` for a name or formation that breaks `state.unit-shape`; `mixed-bases` for
differing bases in close order; `formation-mismatch` for stands off their slots; `off-table`;
`stand-overlap`; and `invalid-base`, `invalid-position` or `invalid-facing` as for stands.

#### Scenario: [state.add-unit-errors#mismatch] Stands not matching the unit
- **GIVEN** a new game
- **WHEN** the unit of `state.add-unit#regiment` is added with its last two stands swapped in
  `args.stands`, and, separately, with its second stand at (121, 100)
- **THEN** the first returns `invalid-stand-list` and the second `formation-mismatch`, and the
  game still has one unit

#### Scenario: [state.add-unit-errors#overlap] Overlapping an existing stand
- **GIVEN** a new game
- **WHEN** the unit of `state.add-unit#regiment` is added with its stands at (20, 0), (40, 0)
  and (20, -20)
- **THEN** it returns the error code `stand-overlap` and the game still has one stand

#### Scenario: [state.add-unit-errors#codes] Invalid units change nothing
- **GIVEN** a new game
- **WHEN** a one-stand unit at (300, 0) is added with the name `""`, and, separately, with the
  formation `{ type: "skirmish", chain: 50, spread: 40 }`, with the new game's stand ID as its
  stand's ID, and with a 25 × 25 mm stand and a 20 × 20 mm stand in close order with 2 files
- **THEN** they return `invalid-name`, `invalid-formation`, `duplicate-id` and `mixed-bases` in
  turn, and the game still has one unit

### Requirement: [state.move-units] Moving units
The `units.move` command SHALL move every stand of every listed unit by `args.by`, as
`stands.move` moves a group (`state.move-group`), with the listed units' stands never blocking
each other. A close-order unit keeps its layout exactly, as every stand moves by the same whole
offset. It SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, and `invalid-position` for an offset that is not two integers.

#### Scenario: [state.move-units#regiment] A regiment moves as one block
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** the unit is moved by (100, 50)
- **THEN** `S1` to `S7` are at (100, 50), (125, 50), (150, 50), (100, 25), (125, 25),
  (150, 25) and (100, 0)

#### Scenario: [state.move-units#contact] Another unit stops the block
- **GIVEN** the 7-stand regiment of `state.close-order#layout` and a one-stand unit whose round
  25 mm stand `B` is at (250, 0)
- **WHEN** the regiment is moved by (200, 0)
- **THEN** it is moved by (175, 0): `S3` is centred at (225, 0), touching `B`

#### Scenario: [state.move-units#errors] Invalid lists change nothing
- **GIVEN** a new game
- **WHEN** `units.move` by (10, 0) is applied with an unknown unit ID, with an empty list, and
  with the new game's unit listed twice
- **THEN** they return `unit-not-found`, `invalid-unit-list` and `invalid-unit-list` in turn,
  and the stand is still at (0, 0)

### Requirement: [state.rotate-unit] Turning a unit
`unit.rotate` SHALL turn a unit about its centre (`state.unit-centre`) to `args.facing`,
0.1° at a time the shorter way round; each stand's facing turns by the same Δ. A close-order unit turns slot 0's centre (`state.turn-point`) and lays the rest out
from it; a skirmish unit turns each stand's centre. If a stand would end off the table or on
another unit's stand, the unit ends at the free step closest to the target
(`state.contact`). Errors are `invalid-facing` and `unit-not-found`.

#### Scenario: [state.rotate-unit#regiment] A rank turns about its centre
- **GIVEN** a close-order unit with 3 files of 25 × 25 mm rect stands `A`, `B` and `C` facing
  0, with `A` at (0, 0) (centre (25, 0))
- **WHEN** the unit is turned to facing 900
- **THEN** `A`, `B` and `C` are at (25, 25), (25, 0) and (25, -25), each facing 900

#### Scenario: [state.rotate-unit#skirmish] A skirmish unit turns as one
- **GIVEN** a skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (100, 0), both
  facing 0
- **WHEN** the unit is turned to facing 1800
- **THEN** `A` is at (100, 0) and `B` at (0, 0), both facing 1800

#### Scenario: [state.rotate-unit#contact] Stopped by another unit
- **GIVEN** the rank of `state.rotate-unit#regiment` and a one-stand unit whose round 25 mm
  stand is at (25, 40)
- **WHEN** the rank is turned to facing 900
- **THEN** it faces a value from 500 to 520 (it touches at about 51.3°; rounding the slots
  can shift that by a few steps), and none of its stands overlaps the other unit's

#### Scenario: [state.rotate-unit#errors] Invalid turns change nothing
- **GIVEN** a new game
- **WHEN** its unit is turned to facing 3600, and an unknown unit is turned to 900
- **THEN** they return `invalid-facing` and `unit-not-found`, and the stand still faces 0

### Requirement: [state.turn-point] Turning a point about a centre
Turning a point at offset (x, y) from a centre by Δ, positive clockwise, SHALL place it at
offset (x·cos Δ + y·sin Δ, −x·sin Δ + y·cos Δ), with sines and cosines from `state.trig`, and
the result is rounded per axis with `Math.round`, −0 stored as 0.

#### Scenario: [state.turn-point#quarter] A quarter turn clockwise
- **GIVEN** the point (0, 10) and the centre (0, 0)
- **WHEN** it is turned by 900
- **THEN** it is at (10, 0)

### Requirement: [state.remove-units] Removing units
The `units.remove` command SHALL remove every listed unit and all its stands, and keep the
other units and stands in their order. An unknown unit SHALL fail with `unit-not-found`, and an
empty list or a repeated ID with `invalid-unit-list`. A failure removes nothing.

#### Scenario: [state.remove-units#remove] Remove a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout` and a one-stand unit whose
  stand `B` is at (300, 0)
- **WHEN** the regiment is removed
- **THEN** the game has exactly one unit and one stand, `B`

#### Scenario: [state.remove-units#errors] Invalid lists remove nothing
- **GIVEN** a new game
- **WHEN** `units.remove` is applied with an unknown unit ID, and with an empty list
- **THEN** they return `unit-not-found` and `invalid-unit-list`, and the game still has its
  unit

### Requirement: [state.group] Grouping stands into a new unit
The `unit.group` command SHALL make `args.unit` from stands in the game, in `standIds` order.
The stands first leave their units (`state.refill`; emptied units are removed). Then the new
unit is appended; the stands list keeps its order. In skirmish the stands keep their places. In
close order slot 0 keeps its place and facing and the rest are laid out from it. The new unit is
then placed as `state.placement` describes.

#### Scenario: [state.group#close-order] Three loose stands become a regiment
- **GIVEN** a 6 × 4 ft table holding only 40 × 20 mm rect stands `A` at (0, 0) facing 900,
  `B` at (100, 0) facing 0 and `C` at (200, 50) facing 0
- **WHEN** they are grouped as a close-order unit with 2 files, `standIds` [`A`, `B`, `C`]
- **THEN** `A`, `B` and `C` are at (0, 0), (0, -40) and (-20, 0), all facing 900
- **AND** the game has one unit, the new one

#### Scenario: [state.group#skirmish] Grouping keeps skirmish positions
- **GIVEN** a 6 × 4 ft table holding only round 25 mm stands `A` at (0, 0) and `B` at (60, 10)
- **WHEN** they are grouped as a skirmish unit
- **THEN** `A` and `B` are still at (0, 0) and (60, 10), and the game has one unit

#### Scenario: [state.group#from-regiment] Taking a stand out of a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout` and a one-stand unit whose
  25 × 25 mm rect stand `B` is at (300, 0) facing 0
- **WHEN** `B` and `S1` are grouped as a skirmish unit
- **THEN** the regiment's `standIds` are `S7`, `S2`, `S3`, `S4`, `S5`, `S6`, with `S7` at
  (0, 0)
- **AND** the new unit, whose `S1` would overlap `S7`, is moved by (-25, 0): `B` is at
  (275, 0) and `S1` at (-25, 0)
- **AND** the game has two units, the regiment and the new unit; `B`'s old unit is gone

#### Scenario: [state.group#nudged] A block that lands on another unit moves aside
- **GIVEN** a 6 × 4 ft table holding only 25 × 25 mm rect stands `A` at (0, 0), `B` at
  (-200, 0) and `C` at (25, 0), all facing 0
- **WHEN** `A` and `B` are grouped as a close-order unit with 2 files, `standIds` [`A`, `B`]
- **THEN** `B` would be laid out at (25, 0), on `C`, so the pair is moved by (0, -25): `A` is at
  (0, -25) and `B` at (25, -25)

### Requirement: [state.placement] A new block that lands on others moves aside
If a stand of a unit being placed (by `unit.group`, `unit.formation`, or the app before
`unit.add`) would be off the table or overlap another unit's stand, the whole unit SHALL move, keeping its layout and facings, by the first free
offset of a search on a 5 mm grid: rings of growing Chebyshev distance (0, 5, 10 mm, …), each
ring nearest first by straight-line distance, ties to the lower y and then the lower x. If none
is free, the command fails with `no-room` and changes nothing.

#### Scenario: [state.placement#no-room] No room for the block
- **GIVEN** a 6 × 4 ft table holding only a stand `X` with a rect base 1829 mm wide and 1171 mm
  deep at (0, -24), and 25 × 25 mm rect stands `A` at (0, 585) and `B` at (100, 585), all
  facing 0 (a strip 48 mm deep is free along the north edge)
- **WHEN** `A` and `B` are grouped as a close-order unit with 1 file
- **THEN** it returns the error code `no-room` and nothing changes

### Requirement: [state.group-errors] Why grouping fails
`unit.group` SHALL fail, changing nothing, with `duplicate-id` if the unit's ID is in use,
`stand-not-found` for an unknown stand, `invalid-stand-list` for an empty or repeated list,
`invalid-name` or `invalid-formation` as in `state.unit-shape`, `mixed-bases` for differing
bases in close order, and `no-room` (`state.placement`).

#### Scenario: [state.group-errors#codes] Invalid groups change nothing
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (20 × 20 mm rect base) at (100, 0)
- **WHEN** `A` and `B` are grouped in close order, and, separately, `A` and an unknown stand
  are grouped in skirmish
- **THEN** they return `mixed-bases` and `stand-not-found`, and the game still has two units

### Requirement: [state.ungroup] Ungrouping a unit
The `unit.ungroup` command SHALL replace a unit, at its place in the units list, with one
one-stand unit per stand, in `standIds` order, with the IDs and names in `args.units`. Each is
close order with 1 file if the old unit was close order, else skirmish with the same `chain` and
`spread`. No stand moves. It SHALL fail with `unit-not-found`, `invalid-unit-list` when `units`
has a different length from `standIds`, `duplicate-id`, or `invalid-name`.

#### Scenario: [state.ungroup#regiment] A regiment breaks into single stands
- **GIVEN** a close-order unit "Spearmen" with 2 files of 25 × 25 mm rect stands `A` at (0, 0)
  and `B` at (25, 0), facing 0
- **WHEN** it is ungrouped into "Spearmen 1" and "Spearmen 2"
- **THEN** there are two units: "Spearmen 1" holding `A` and "Spearmen 2" holding `B`, each
  close order with 1 file, and `A` and `B` haven't moved

#### Scenario: [state.ungroup#count] One name per stand
- **GIVEN** the unit of `state.ungroup#regiment`
- **WHEN** it is ungrouped with only one entry in `units`
- **THEN** it returns `invalid-unit-list` and the unit is unchanged

### Requirement: [state.rename-unit] Renaming a unit
The `unit.rename` command SHALL set a unit's name. A name that breaks `state.model` SHALL fail
with `invalid-name`, and an unknown unit with `unit-not-found`.

#### Scenario: [state.rename-unit#rename] Rename
- **GIVEN** a new game
- **WHEN** its unit is renamed "Skinks", and then to `"Skinks "` (trailing space)
- **THEN** the first succeeds and the unit is named "Skinks"; the second returns
  `invalid-name` and the name is still "Skinks"

### Requirement: [state.set-formation] Changing a unit's formation
The `unit.formation` command SHALL set a unit's formation. Into skirmish, no stand moves. Into
close order, from skirmish or with other files, the first stand keeps its position and facing,
the rest are laid out from it, and the unit is placed as `state.placement` describes. It SHALL
fail, changing nothing, with `mixed-bases` for differing bases in close order,
`invalid-formation`, `unit-not-found`, or `no-room`.

#### Scenario: [state.set-formation#to-skirmish] A regiment breaks into skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its formation is set to skirmish with `chain` 25 and `spread` 229
- **THEN** no stand moves and the unit is a skirmish unit

#### Scenario: [state.set-formation#files] Reforming to more files
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its formation is set to close order with 4 files
- **THEN** `S1` to `S7` are at (0, 0), (25, 0), (50, 0), (75, 0), (0, -25), (25, -25) and
  (50, -25)

#### Scenario: [state.set-formation#to-close-order] Skirmish forms up
- **GIVEN** a skirmish unit of 25 × 25 mm rect stands `A` at (0, 0) facing 0 and `B` at
  (60, 40) facing 900
- **WHEN** its formation is set to close order with 2 files
- **THEN** `A` is at (0, 0) and `B` at (25, 0), both facing 0

## REMOVED Requirements

### Requirement: [state.add-stand] Adding a stand
**Reason**: Every stand belongs to a unit, so a stand can no longer be added on its own.
**Migration**: Use `unit.add` (`state.add-unit`) with a one-stand unit.
