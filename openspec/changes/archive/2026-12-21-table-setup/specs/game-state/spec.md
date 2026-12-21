# Spec Delta

## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL have exactly, in order: `table`, `{ width, depth, mat }`,
sizes above 0, `mat` a mat ID (`mat.catalog`); `terrain` (`terrain.piece`); `stands`, a list
of `{ id, base, position: { x, y }, facing, wounds? }` (`token.wounds`), `base` as
`state.bases` says, `facing` in tenths of a degree, 0–3599; `units` (`state.unit-shape`);
`rolls` (`dice.state`); and optional fields (`loose.state`, `deploy.state`). Breaking a rule
fails decoding with `invalid-shape` at the offending path.

#### Scenario: [state.model#example] Default game as JSON
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT` and whose unit ID is
  `U1nitXq8_Pw3rTz-k7Ld5`
- **WHEN** it is encoded as JSON
- **THEN** the text is exactly
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}`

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
A command SHALL be an object of exactly two fields: `type`, a string `<entity>.<verb>`, and
`args`, whose exact shape `type` fixes. The stand commands are exactly
`stand.move` `{ standId, to: { x, y } }`, `stand.rotate` `{ standId, facing }`, `stands.move` `{
standIds, by: { x, y } }` and `stands.remove` `{ standIds }`. The rest are unit
(`state.unit-commands`), dice (`dice.commands`), table (`state.set-mat`, `setup.command`),
terrain, token (`token.commands`) and loose (`loose.commands`) ones.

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
