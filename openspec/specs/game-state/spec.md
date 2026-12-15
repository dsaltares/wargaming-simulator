# game-state Specification

## Purpose

The game state is the single, renderer-independent description of a game: the table and the
pieces on it, in millimetres. It changes only through commands, so that later features (undo,
save, multiplayer, AI) can all be built on the same stream of commands.

## Requirements

### Requirement: [state.coords] Positions are millimetres on the table plane
The game state SHALL express every length in millimetres and every position as `(x, y)` on the
table plane, with the origin at the table's centre, `x` increasing toward the east (right-hand)
edge and `y` increasing toward the north (far) edge, as seen from the south long edge.

#### Scenario: [state.coords#corners] Table corners
- **GIVEN** a table 1829 mm wide (x) and 1219 mm deep (y)
- **WHEN** its corners are computed from the state
- **THEN** they are (-914.5, -609.5), (914.5, -609.5), (914.5, 609.5) and (-914.5, 609.5)

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL be an object with exactly two fields. `table` is `{ width, depth }`, both
greater than 0. `stands` is a list whose items are exactly `{ id, base, position: { x, y },
facing }`: `id` is an entity ID; `base` is tagged by `shape`, and the only shape is
`{ shape: "rect", width, depth }` with sizes greater than 0; `facing` is in tenths of a degree,
0–3599 (0 north, 900 east). Every number is an integer (`state.integers`).

#### Scenario: [state.model#example] Default game as JSON
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT`
- **WHEN** it is encoded as JSON
- **THEN** the text is exactly
  `{"table":{"width":1829,"depth":1219},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}`

#### Scenario: [state.model#extra-field] Unknown fields are rejected
- **WHEN** the default-game JSON with an added top-level field `"turn": 1` is decoded as a game
  state
- **THEN** it fails with the error code `invalid-shape` and the path `turn`

#### Scenario: [state.model#unknown-shape] Unknown base shape
- **WHEN** the default-game JSON with the stand's base replaced by
  `{"shape":"round","diameter":25}` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.base.shape`

#### Scenario: [state.model#facing-range] Facing outside 0–3599
- **WHEN** the default-game JSON with the stand's `"facing": 3600` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.facing`

### Requirement: [state.ids] Entity IDs are opaque random strings
Every entity in the game state SHALL get an ID when it is created: a random string of 21
characters from `A–Z`, `a–z`, `0–9`, `_` and `-`. IDs carry no meaning; nothing parses them or
derives them from names, positions or order.

#### Scenario: [state.ids#format] Generated stand ID
- **WHEN** a new game is created
- **THEN** its stand's ID matches `^[A-Za-z0-9_-]{21}$`

#### Scenario: [state.ids#unique] New games get new IDs
- **WHEN** two new games are created
- **THEN** their stands' IDs differ

### Requirement: [state.initial] A new game has a 6 × 4 ft table and one stand
A new game SHALL have a table 1829 mm wide and 1219 mm deep (6 × 4 ft to the nearest mm), and exactly one stand with a
square base 25 mm × 25 mm, its centre at (0, 0) and facing 0° (toward north).

#### Scenario: [state.initial#default] Default game
- **WHEN** a new game is created
- **THEN** the table is 1829 mm × 1219 mm
- **AND** there is exactly one stand: 25 mm × 25 mm, centred at (0, 0), facing 0°

### Requirement: [state.command-model] A command is a type and typed arguments
A command SHALL be an object with exactly two fields: `type`, a string `<entity>.<verb>` naming
the command, and `args`, an object whose exact shape is fixed by `type`. This change defines one
command, `stand.move`, whose `args` are exactly `{ standId, to: { x, y } }`: the ID of the stand
to move and the requested centre position in mm.

#### Scenario: [state.command-model#example] A move command as JSON
- **WHEN** a command moving the stand `V1StGXR8_Z5jdHi6B-myT` to (300, -200) is encoded as JSON
- **THEN** the text is exactly
  `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}`

#### Scenario: [state.command-model#args-by-type] Arguments must match the type
- **WHEN** `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}` is decoded as a
  command
- **THEN** it fails with the error code `invalid-shape` and the path `args.to`

### Requirement: [state.integers] All stored numbers are integers
Every length and position in the game state and in commands SHALL be a whole number of
millimetres, and every angle a whole number of tenths of a degree. Values a command computes
(such as a clamped position) SHALL be rounded with JavaScript's `Math.round` (halves round up,
toward +∞), and negative zero SHALL be stored as 0. Then peers in any browser hold identical
states.

#### Scenario: [state.integers#non-integer-command] Fractional target is rejected
- **GIVEN** a new game
- **WHEN** a `stand.move` command moves its stand to (300.4, 0)
- **THEN** it returns the error code `invalid-position` and the stand stays at (0, 0)

#### Scenario: [state.integers#decode] Fractional values don't decode
- **WHEN** the default-game JSON with the stand's position `{"x":12.5,"y":0}` is decoded as a
  game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.position.x`

#### Scenario: [state.integers#clamp-round] Clamped half millimetres use Math.round
- **GIVEN** a game state like a new game's, but whose stand's base is 24 mm × 24 mm
- **WHEN** the stand is moved to (2000, 0), and then to (-2000, 0)
- **THEN** it is centred at (903, 0) after the first move (914.5 − 12 = 902.5, rounded up) and
  at (-902, 0) after the second (−902.5, rounded up)

#### Scenario: [state.integers#negative-zero] No negative zero
- **GIVEN** a new game
- **WHEN** a `stand.move` command built in code moves its stand to (-0, 5)
- **THEN** the stand's x is 0, not negative zero

### Requirement: [state.canonical] Equal values encode to identical text
Encoding a game state or a command SHALL produce one canonical JSON text: no whitespace, object
keys in the order the data model lists them (as in `state.model#example` and
`state.command-model#example`), and numbers in their shortest round-trip form. Two equal values
SHALL encode byte-for-byte identically however they were built, so they can be compared or
hashed.

#### Scenario: [state.canonical#key-order] Construction order does not matter
- **GIVEN** two equal game states, one built with each object's keys in model order and one
  with every object's keys in reverse order
- **WHEN** both are encoded as JSON
- **THEN** the two texts are identical, and equal to the model-order text

#### Scenario: [state.canonical#command] Command encoding is canonical
- **GIVEN** a `stand.move` command built as `{ args: { to: { y: -200, x: 300 }, standId }, type }`
- **WHEN** it is encoded as JSON
- **THEN** the text lists `type` before `args`, `standId` before `to`, and `x` before `y`

### Requirement: [state.serializable] State and commands survive JSON unchanged
Encoding a game state or a command as JSON and decoding it back SHALL yield an equal value.

#### Scenario: [state.serializable#state-roundtrip] State survives JSON
- **GIVEN** a new game whose stand was then moved to (120, -33)
- **WHEN** the state is encoded as JSON and decoded back
- **THEN** the result deep-equals the original state

#### Scenario: [state.serializable#command-roundtrip] Command survives JSON
- **GIVEN** a `stand.move` command moving a new game's stand to (300, -200)
- **WHEN** it is encoded as JSON, decoded back and applied to that game
- **THEN** the resulting state equals the result of applying the original command

### Requirement: [state.commands] State changes only through commands
Applying a command SHALL be a pure operation: given a state and a command it returns either a
new state or an error, and it never modifies the state it was given. There SHALL be no other way
to change the game state.

#### Scenario: [state.commands#immutable] Previous state is untouched
- **GIVEN** a new game `s0` and a deep copy of it
- **WHEN** a `stand.move` command moving its stand to (300, -200) is applied to `s0`
- **THEN** the result has the stand at (300, -200)
- **AND** `s0` still deep-equals its copy, with the stand at (0, 0)

#### Scenario: [state.commands#deterministic] Same input, same output
- **WHEN** the same command is applied twice to the same state
- **THEN** both results deep-equal each other

### Requirement: [state.move-stand] Moving a stand keeps its base on the table
The `stand.move` command SHALL place the stand's centre at `args.to`, clamped per axis so that
the whole base stays within the table edges.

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

### Requirement: [state.command-errors] Invalid commands are rejected without effect
A command that cannot be applied SHALL return an error with a stable code and leave the state
unchanged. Moving a stand that does not exist SHALL fail with `stand-not-found`; a position
that is not a pair of integers SHALL fail with `invalid-position`.

#### Scenario: [state.command-errors#unknown-stand] Unknown stand
- **GIVEN** a new game
- **WHEN** a `stand.move` command with `standId` `AAAAAAAAAAAAAAAAAAAAA` (no such stand) is
  applied
- **THEN** it returns the error code `stand-not-found`
- **AND** no new state is produced

#### Scenario: [state.command-errors#non-finite] Non-finite position
- **GIVEN** a new game
- **WHEN** a `stand.move` command moves its stand to (NaN, 10), and another to (Infinity, 10)
- **THEN** each returns the error code `invalid-position`
- **AND** the stand remains at (0, 0)

### Requirement: [state.decode] Decoding JSON validates it
Reading a game state or a command from JSON text SHALL check it against its shape. Text that is
not JSON SHALL fail with `invalid-json`; JSON that does not match (missing or unknown fields,
wrong field types, an unknown command type, non-finite numbers) SHALL fail with
`invalid-shape`, naming the path of the first offending field. Decoding never throws.

#### Scenario: [state.decode#not-json] Not JSON
- **WHEN** the text `{"type": "stand.move",` is decoded as a command
- **THEN** it fails with the error code `invalid-json`

#### Scenario: [state.decode#wrong-shape] Wrong field type
- **WHEN** the text
  `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":"10","y":0}}}` is
  decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.to.x`

#### Scenario: [state.decode#unknown-type] Unknown command type
- **WHEN** the text `{"type":"stand.fly","args":{}}` is decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `type`

#### Scenario: [state.decode#valid] Valid command
- **WHEN** the text
  `{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":10,"y":-5}}}` is
  decoded as a command
- **THEN** it succeeds with a `stand.move` of stand `V1StGXR8_Z5jdHi6B-myT` to (10, -5)
