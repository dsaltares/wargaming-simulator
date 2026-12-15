# Spec Delta

## Purpose

The game state is the single, renderer-independent description of a game: the table and the
pieces on it, in millimetres. It changes only through commands, so that later features (undo,
save, multiplayer, AI) can all be built on the same stream of commands.

## ADDED Requirements

### Requirement: [state.coords] Positions are millimetres on the table plane
The game state SHALL express every length in millimetres and every position as `(x, y)` on the
table plane, with the origin at the table's centre, `x` increasing toward the east (right-hand)
edge and `y` increasing toward the north (far) edge, as seen from the south long edge.

#### Scenario: [state.coords#corners] Table corners
- **GIVEN** a table 1828.8 mm wide (x) and 1219.2 mm deep (y)
- **WHEN** its corners are computed from the state
- **THEN** they are (-914.4, -609.6), (914.4, -609.6), (914.4, 609.6) and (-914.4, 609.6)

### Requirement: [state.initial] A new game has a 6 × 4 ft table and one stand
A new game SHALL have a table 1828.8 mm wide and 1219.2 mm deep, and exactly one stand with id
`stand-1`, a square base 25 mm × 25 mm, its centre at (0, 0) and facing 0° (toward north).

#### Scenario: [state.initial#default] Default game
- **WHEN** a new game is created
- **THEN** the table is 1828.8 mm × 1219.2 mm
- **AND** the only stand is `stand-1`, 25 mm × 25 mm, centred at (0, 0), facing 0°

### Requirement: [state.serializable] State and commands are plain data
The game state and every command SHALL be plain data: converting them to JSON and back yields
an equal value, with no functions, class instances, `undefined` values or non-finite numbers.

#### Scenario: [state.serializable#state-roundtrip] State survives JSON
- **GIVEN** a new game whose stand was then moved to (120.5, -33)
- **WHEN** the state is converted to JSON and parsed back
- **THEN** the result deep-equals the original state

#### Scenario: [state.serializable#command-roundtrip] Command survives JSON
- **GIVEN** a command moving `stand-1` to (300, -200)
- **WHEN** it is converted to JSON, parsed back and applied to a new game
- **THEN** the resulting state equals the result of applying the original command

### Requirement: [state.commands] State changes only through commands
Applying a command SHALL be a pure operation: given a state and a command it returns either a
new state or an error, and it never modifies the state it was given. There SHALL be no other way
to change the game state.

#### Scenario: [state.commands#immutable] Previous state is untouched
- **GIVEN** a new game `s0` and a deep copy of it
- **WHEN** a command moving `stand-1` to (300, -200) is applied to `s0`
- **THEN** the result has `stand-1` at (300, -200)
- **AND** `s0` still deep-equals its copy, with `stand-1` at (0, 0)

#### Scenario: [state.commands#deterministic] Same input, same output
- **WHEN** the same command is applied twice to the same state
- **THEN** both results deep-equal each other

### Requirement: [state.move-stand] Moving a stand keeps its base on the table
The move-stand command SHALL place the stand's centre at the requested position, clamped
per axis so that the whole base stays within the table edges.

#### Scenario: [state.move-stand#inside] Move within the table
- **GIVEN** a new game
- **WHEN** `stand-1` is moved to (300, -200)
- **THEN** `stand-1` is centred at (300, -200)

#### Scenario: [state.move-stand#clamp-east] Past the east edge
- **GIVEN** a new game
- **WHEN** `stand-1` is moved to (2000, 100)
- **THEN** `stand-1` is centred at (901.9, 100)

#### Scenario: [state.move-stand#clamp-corner] Past the south-west corner
- **GIVEN** a new game
- **WHEN** `stand-1` is moved to (-5000, -5000)
- **THEN** `stand-1` is centred at (-901.9, -597.1)

#### Scenario: [state.move-stand#edge-exact] Exactly at the limit
- **GIVEN** a new game
- **WHEN** `stand-1` is moved to (901.9, 597.1)
- **THEN** `stand-1` is centred at (901.9, 597.1)

### Requirement: [state.command-errors] Invalid commands are rejected without effect
A command that cannot be applied SHALL return an error with a stable code and leave the state
unchanged. Moving a stand that does not exist SHALL fail with `stand-not-found`; a position
that is not a pair of finite numbers SHALL fail with `invalid-position`.

#### Scenario: [state.command-errors#unknown-stand] Unknown stand
- **GIVEN** a new game
- **WHEN** a command moves `stand-99` to (0, 0)
- **THEN** it returns the error code `stand-not-found`
- **AND** no new state is produced

#### Scenario: [state.command-errors#non-finite] Non-finite position
- **GIVEN** a new game
- **WHEN** a command moves `stand-1` to (NaN, 10), and another to (Infinity, 10)
- **THEN** each returns the error code `invalid-position`
- **AND** `stand-1` remains at (0, 0)

### Requirement: [state.decode] Decoding JSON validates it
Reading a game state or a command from JSON text SHALL check it against the expected shape. Text
that is not JSON SHALL fail with `invalid-json`; JSON that does not match the shape (missing fields or
fields of the wrong type, an unknown command type, non-finite numbers) SHALL fail with `invalid-shape`,
naming the path of the first offending field. Decoding never throws.

#### Scenario: [state.decode#not-json] Not JSON
- **WHEN** the text `{"type": "stand.move",` is decoded as a command
- **THEN** it fails with the error code `invalid-json`

#### Scenario: [state.decode#wrong-shape] Wrong shape
- **WHEN** the text `{"type":"stand.move","standId":"stand-1","to":{"x":"10","y":0}}` is decoded
  as a command
- **THEN** it fails with the error code `invalid-shape` and the path `to.x`

#### Scenario: [state.decode#unknown-type] Unknown command type
- **WHEN** the text `{"type":"stand.fly","standId":"stand-1"}` is decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `type`

#### Scenario: [state.decode#valid] Valid command
- **WHEN** the text `{"type":"stand.move","standId":"stand-1","to":{"x":10,"y":-5}}` is decoded
  as a command
- **THEN** it succeeds with a move of `stand-1` to (10, -5)
