## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL have exactly four fields, in this order: `table`, `{ width, depth }`,
both above 0; `stands`, a list of `{ id, base, position: { x, y }, facing }`, with `base` as
`state.bases` says and `facing` in tenths of a degree, 0–3599 (0 north, 900 east); `units`
(`state.unit-shape`); and `rolls`, the roll log (`dice.state`). Every number is an integer
(`state.integers`). Decoding text that breaks a rule fails with `invalid-shape` at the path of
the offending field.

#### Scenario: [state.model#example] Default game as JSON
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT` and whose unit ID is
  `U1nitXq8_Pw3rTz-k7Ld5`
- **WHEN** it is encoded as JSON
- **THEN** the text is exactly
  `{"table":{"width":1829,"depth":1219},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}`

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

### Requirement: [state.command-model] A command is a type and typed arguments
A command SHALL be an object with exactly two fields: `type`, a string `<entity>.<verb>` naming
the command, and `args`, an object whose exact shape is fixed by `type`. The stand commands and
their `args` are exactly: `stand.move` `{ standId, to: { x, y } }`; `stand.rotate`
`{ standId, facing }`; `stands.move` `{ standIds, by: { x, y } }`; and `stands.remove`
`{ standIds }`. The unit commands are those of `state.unit-commands` and the dice commands those of
`dice.commands`; there are no others.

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
  `{"table":{"width":1829,"depth":1219},"stands":[],"units":[],"rolls":[]}`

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
