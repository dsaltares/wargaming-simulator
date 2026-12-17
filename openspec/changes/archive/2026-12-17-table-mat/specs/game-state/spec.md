## ADDED Requirements

### Requirement: [state.set-mat] Setting the table mat
The `table.set-mat` command SHALL set the table's mat to the mat it names, which may be the
current one, and change nothing else. A mat that isn't in `mat.catalog` fails to decode with
`invalid-shape` at the path `args.mat`.

#### Scenario: [state.set-mat#desert] Set the Desert mat
- **GIVEN** a new game
- **WHEN** `table.set-mat` with `mat` `desert` is applied
- **THEN** the table is 1829 × 1219 mm with the mat `desert`, and the stands and units are
  unchanged

#### Scenario: [state.set-mat#json] The command as JSON
- **WHEN** `{"type":"table.set-mat","args":{"mat":"snow"}}` is decoded as a command and encoded
  again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [state.set-mat#unknown] An unknown mat
- **WHEN** `{"type":"table.set-mat","args":{"mat":"lava"}}` is decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.mat`

### Requirement: [state.mat-default] A game state without a mat gets Grass
Decoding a game state whose table has no `mat` SHALL succeed and give the mat `grass`, so games
saved before mats existed still load. Encoding always writes the mat.

#### Scenario: [state.mat-default#missing] An older game state
- **WHEN** the text of `state.model#example` with `,"mat":"grass"` removed is decoded as a game
  state and encoded again
- **THEN** it decodes with the mat `grass`, and the encoded text is exactly the text of
  `state.model#example`

## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL have exactly four fields, in this order: `table`, `{ width, depth, mat }`,
sizes above 0 and `mat` a mat ID (`mat.catalog`); `stands`, a list of `{ id, base, position: {
x, y }, facing }`, with `base` as `state.bases` says and `facing` in tenths of a degree, 0–3599
(0 north, 900 east); `units` (`state.unit-shape`); and `rolls`, the roll log (`dice.state`).
Decoding text that breaks a rule fails with `invalid-shape` at the path of the offending field.

#### Scenario: [state.model#example] Default game as JSON
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT` and whose unit ID is
  `U1nitXq8_Pw3rTz-k7Ld5`
- **WHEN** it is encoded as JSON
- **THEN** the text is exactly
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}`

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
A new game SHALL have a table 1829 mm wide and 1219 mm deep (6 × 4 ft to the nearest mm) on the
Grass mat (`grass`), exactly one stand with a square base 25 mm × 25 mm, its centre at (0, 0)
and facing 0° (toward north), and exactly one unit holding that stand: named "Unit 1", in
skirmish formation with `chain` 25 and `spread` 229. The stand and the unit get new IDs
(`state.ids`).

#### Scenario: [state.initial#default] Default game
- **WHEN** a new game is created
- **THEN** the table is 1829 mm × 1219 mm, with the mat `grass`
- **AND** there is exactly one stand: 25 mm × 25 mm, centred at (0, 0), facing 0°

#### Scenario: [state.initial#unit] The new game's unit
- **WHEN** a new game is created
- **THEN** there is exactly one unit, named "Unit 1", with the formation
  `{ type: "skirmish", chain: 25, spread: 229 }` and the stand as its only stand
- **AND** its ID matches `^[A-Za-z0-9_-]{21}$` and differs from the stand's

### Requirement: [state.command-model] A command is a type and typed arguments
A command SHALL be an object with exactly two fields: `type`, a string `<entity>.<verb>`, and
`args`, an object whose exact shape is fixed by `type`. The stand commands are exactly
`stand.move` `{ standId, to: { x, y } }`, `stand.rotate` `{ standId, facing }`, `stands.move` `{
standIds, by: { x, y } }` and `stands.remove` `{ standIds }`. Besides these there are only the
unit commands (`state.unit-commands`), the dice commands (`dice.commands`) and `table.set-mat`
(`state.set-mat`).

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

### Requirement: [state.bases] A base is a rect, a round or an oval
A stand's base SHALL be tagged by `shape` and be exactly one of `{ shape: "rect", width, depth
}`, `{ shape: "round", diameter }` or `{ shape: "oval", width, depth }`, with every size an
integer greater than 0, in mm. `width` runs across the stand's front, `depth` from front to
back.

#### Scenario: [state.bases#shapes] Round and oval bases decode
- **WHEN** the text
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"round","diameter":32},"position":{"x":0,"y":0},"facing":0},{"id":"BBBBBBBBBBBBBBBBBBBBB","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":0},"facing":900}],"units":[{"id":"UUUUUUUUUUUUUUUUUUUUU","name":"Unit","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA","BBBBBBBBBBBBBBBBBBBBB"]}],"rolls":[]}`
  is decoded as a game state
- **THEN** it succeeds with a round stand of diameter 32 mm and an oval stand 35 mm wide and
  60 mm deep facing 90°
- **AND** encoding the result gives back exactly the same text

#### Scenario: [state.bases#round-extra] A round base has only a diameter
- **WHEN** the default-game JSON with the stand's base replaced by
  `{"shape":"round","diameter":25,"width":25}` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.base.width`

### Requirement: [state.remove-stands] Removing stands
The `stands.remove` command SHALL remove every listed stand and keep the others in their order.
A removed stand leaves its unit; a close-order unit then refills its gaps (`state.refill`), and
a unit left with no stands is removed. It SHALL fail with `stand-not-found` if a listed stand
does not exist, and with `invalid-stand-list` for an empty list or a repeated ID. A failure
removes nothing.

#### Scenario: [state.remove-stands#remove] Remove two of three
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `B`
  (round base, 25 mm across) at (100, 0) and `C` (25 × 25 mm rect base) at (200, 0)
- **WHEN** `A` and `C` are removed
- **THEN** the game has exactly one stand, `B`, and exactly one unit, `B`'s

#### Scenario: [state.remove-stands#all] Remove every stand
- **GIVEN** a new game
- **WHEN** its stand is removed
- **THEN** the game has no stands and no units, and encoding it as JSON gives
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"stands":[],"units":[],"rolls":[]}`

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
