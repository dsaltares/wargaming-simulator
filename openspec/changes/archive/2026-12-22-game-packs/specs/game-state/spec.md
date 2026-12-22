# game-state Specification Delta

## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL have exactly, in order: `table`, `{ width, depth, mat }`,
sizes above 0, `mat` an ID (`mat.catalog`); `terrain` (`terrain.piece`); `stands`, each
`{ id, base, position: { x, y }, facing, wounds? }` (`token.wounds`), `base` as
`state.bases` says, `facing` in tenths of a degree, 0–3599; `units` (`state.unit-shape`);
`rolls` (`dice.state`); and optionally `loose.state`, `deploy.state` and `pack.state`.
Breaking a rule fails decoding with `invalid-shape` at the offending path.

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

### Requirement: [state.initial] A new game has a 6 × 4 ft table and one stand
A new Generic game SHALL have a table 1829 mm wide and 1219 mm deep (6 × 4 ft to the nearest mm) on the
Grass mat (`grass`), exactly one stand with a square base 25 mm × 25 mm, its centre at (0, 0)
and facing 0° (toward north), and exactly one unit holding that stand: named "Unit 1", in
skirmish formation with `chain` 25 and `spread` 229. The stand and the unit get new IDs
(`state.ids`). Elsewhere, "a new game" means this one; `pack.new-game` has Triumph!'s.

#### Scenario: [state.initial#default] Default game
- **WHEN** a new game is created
- **THEN** the table is 1829 mm × 1219 mm, with the mat `grass`
- **AND** there is exactly one stand: 25 mm × 25 mm, centred at (0, 0), facing 0°

#### Scenario: [state.initial#unit] The new game's unit
- **WHEN** a new game is created
- **THEN** there is exactly one unit, named "Unit 1", with the formation
  `{ type: "skirmish", chain: 25, spread: 229 }` and the stand as its only stand
- **AND** its ID matches `^[A-Za-z0-9_-]{21}$` and differs from the stand's
