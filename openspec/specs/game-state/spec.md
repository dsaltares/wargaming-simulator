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
facing }`: `id` is an entity ID, and no two stands share one; `base` is a base as
`state.bases` describes; `facing` is in tenths of a degree, 0–3599 (0 north, 900 east). Every
number is an integer (`state.integers`).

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
  `{"shape":"hex","width":25}` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.base.shape`

#### Scenario: [state.model#facing-range] Facing outside 0–3599
- **WHEN** the default-game JSON with the stand's `"facing": 3600` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.facing`

#### Scenario: [state.model#duplicate-id] Stand IDs are distinct
- **WHEN** a game state whose two stands both have the ID `AAAAAAAAAAAAAAAAAAAAA` is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `stands.1.id`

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
the command, and `args`, an object whose exact shape is fixed by `type`. The command types and
their `args` are exactly: `stand.move` `{ standId, to: { x, y } }`; `stand.rotate`
`{ standId, facing }`; `stand.add` `{ stand }`, a stand as in `state.model`; `stands.move`
`{ standIds, by: { x, y } }`; and `stands.remove` `{ standIds }`, where `standIds` is a list of
stand IDs.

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
  - `{"type":"stand.add","args":{"stand":{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}}}`
  - `{"type":"stands.move","args":{"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"],"by":{"x":10,"y":-5}}}`
  - `{"type":"stands.remove","args":{"standIds":["Uakgb_J5m9g-0JDMbcJqL"]}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [state.command-model#rotate-args] Rotate needs a facing
- **WHEN** `{"type":"stand.rotate","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}` is decoded as
  a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.facing`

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
The `stand.move` command SHALL place the stand's centre at `args.to`, clamped per axis to the
stand's on-table limits at its facing (`state.on-table`). The stand may pass over other stands
on the way; if its base would overlap one where it ends, it SHALL end short of it
(`state.contact`). Its facing never changes.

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
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (200, 0)
- **THEN** `A` is centred at (200, 0) and `B` is still at (100, 0)

#### Scenario: [state.move-stand#through] Ending against the stand at the target
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `B`
  (round base, 25 mm across) at (100, 0) and `C` (round base, 25 mm across) at (200, 0)
- **WHEN** `A` is moved to (200, 0)
- **THEN** `A` is centred at (175, 0), touching `C`, having passed over `B`

#### Scenario: [state.move-stand#contact] A blocked target stops at contact
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (100, 0)
- **THEN** `A` is centred at (75, 0), touching `B`, and `B` is still at (100, 0)

#### Scenario: [state.move-stand#clamp-then-contact] Clamped target that is blocked
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (895, 0)
- **WHEN** `A` is moved to (2000, 0)
- **THEN** `A` is centred at (870, 0), touching `B`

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

### Requirement: [state.bases] A base is a rect, a round or an oval
A stand's base SHALL be tagged by `shape` and be exactly one of `{ shape: "rect", width,
depth }`, `{ shape: "round", diameter }` or `{ shape: "oval", width, depth }`, with every size
an integer greater than 0, in mm. `width` runs across the stand's front, `depth` from front to
back.

#### Scenario: [state.bases#shapes] Round and oval bases decode
- **WHEN** the text
  `{"table":{"width":1829,"depth":1219},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"round","diameter":32},"position":{"x":0,"y":0},"facing":0},{"id":"BBBBBBBBBBBBBBBBBBBBB","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":0},"facing":900}]}`
  is decoded as a game state
- **THEN** it succeeds with a round stand of diameter 32 mm and an oval stand 35 mm wide and
  60 mm deep facing 90°
- **AND** encoding the result gives back exactly the same text

#### Scenario: [state.bases#round-extra] A round base has only a diameter
- **WHEN** the default-game JSON with the stand's base replaced by
  `{"shape":"round","diameter":25,"width":25}` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `stands.0.base.width`

### Requirement: [state.trig] Sines and cosines of facings are the same everywhere
The game state's geometry SHALL take the sine and cosine of a facing `f` (0–3599 tenths of a
degree) from a table of `Math.sin(f × π / 1800)` and `Math.cos(f × π / 1800)`, each rounded to 9
decimal places as `Math.round(v × 10⁹) / 10⁹`, with every −0 stored as 0. Every value lies far
from a rounding midpoint, so any browser's engine builds the same table.

#### Scenario: [state.trig#exact] Values at notable facings
- **WHEN** the sine and cosine of facings 0, 300, 450, 600, 900, 1800 and 2700 are read
- **THEN** they are exactly: sin 0 = 0, cos 0 = 1; sin 300 = 0.5, cos 300 = 0.866025404;
  sin 450 = cos 450 = 0.707106781; sin 600 = 0.866025404, cos 600 = 0.5; sin 900 = 1,
  cos 900 = 0; sin 1800 = 0, cos 1800 = −1; sin 2700 = −1, cos 2700 = 0
- **AND** none of these zeros is −0

#### Scenario: [state.trig#symmetry] Symmetries hold exactly
- **WHEN** every facing `f` from 0 to 3599 is checked
- **THEN** sin `f` equals cos `(f + 2700) mod 3600` exactly
- **AND** sin `(f + 1800) mod 3600` equals −(sin `f`) exactly, except that both are 0 when
  either is

#### Scenario: [state.trig#margin] Far from every rounding midpoint
- **WHEN** every facing `f` from 0 to 3599 is checked
- **THEN** `Math.sin(f × π / 1800) × 10⁹` and `Math.cos(f × π / 1800) × 10⁹` each differ from
  the nearest `k + 0.5` (for an integer `k`) by at least 10⁻⁴, that is 10⁻¹³ before scaling,
  far more than engines' sines differ from each other

### Requirement: [state.footprint] A base is turned to its stand's facing
A stand's footprint SHALL be its base turned about the stand's centre to its facing. A base's
`width` runs across the stand's front and its `depth` from front to back: at facing 0 the
width lies along x and the front is the north side.

#### Scenario: [state.footprint#north] Facing north
- **GIVEN** a stand with a rect base 40 mm wide and 20 mm deep at (0, 0) facing 0
- **WHEN** its footprint is computed
- **THEN** its corners are (−20, −10), (20, −10), (20, 10) and (−20, 10) within 10⁻⁹ mm
- **AND** the midpoint of its front edge is (0, 10)

#### Scenario: [state.footprint#east] Facing east
- **GIVEN** a stand with a rect base 40 mm wide and 20 mm deep at (0, 0) facing 900
- **WHEN** its footprint is computed
- **THEN** its corners are (−10, −20), (10, −20), (10, 20) and (−10, 20) within 10⁻⁹ mm
- **AND** the midpoint of its front edge is (10, 0)

#### Scenario: [state.footprint#oval] Oval facing east
- **GIVEN** a stand with an oval base 35 mm wide and 60 mm deep at (0, 0) facing 900
- **WHEN** its footprint is computed
- **THEN** it reaches from x = −30 to 30 and from y = −17.5 to 17.5 within 10⁻⁹ mm

### Requirement: [state.on-table] A base stays on the table at its facing
A stand's centre SHALL stay within its on-table limits: x from round(−W/2 + ex) to
round(W/2 − ex) and y from round(−D/2 + ey) to round(D/2 − ey), where W and D are the table's
width and depth, ex and ey are half the width and depth of the footprint's axis-aligned
bounding box, and round is `Math.round`.

#### Scenario: [state.on-table#rotated-rect] A rect turned east
- **GIVEN** a 6 × 4 ft table holding only stand `A` (rect base 40 mm wide, 20 mm deep) at (0, 0) facing 900
- **WHEN** `A` is moved to (2000, 0)
- **THEN** `A` is centred at (905, 0) (914.5 − 10 = 904.5, rounded up)

#### Scenario: [state.on-table#round-corner] A round base in the north-west corner
- **GIVEN** a 6 × 4 ft table holding only stand `A` (round base, 60 mm across) at (0, 0)
- **WHEN** `A` is moved to (-5000, 5000)
- **THEN** `A` is centred at (-884, 580)

#### Scenario: [state.on-table#oval-diagonal] An oval at 45°
- **GIVEN** a 6 × 4 ft table holding only stand `A` (oval base 35 mm wide, 60 mm deep) at (0, 0) facing 450
- **WHEN** `A` is moved to (2000, 0)
- **THEN** `A` is centred at (890, 0) (its half-width along x is √((17.5·cos 45°)² +
  (30·sin 45°)²) ≈ 24.56 mm, and 914.5 − 24.56 ≈ 889.94)

### Requirement: [state.overlap] Bases may touch but not overlap
Two bases SHALL overlap when their footprints share area, judged with a tolerance of 0.1 mm:
footprints that touch or are apart never overlap, and footprints that cross by more than 0.1
mm always do. In between the result may be either, but is the same in every browser. A stand
never overlaps itself.

#### Scenario: [state.overlap#rects] Square bases side by side
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0)
- **WHEN** a stand with a 25 × 25 mm rect base is added at (25, 0), and, separately, at (24, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#rounds] Round bases
- **GIVEN** a 6 × 4 ft table holding only stand `A` (round base, 25 mm across) at (0, 0)
- **WHEN** a stand with a round 25 mm base is added at (0, 25), and, separately, at (0, 24)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#rotated-rect] A square turned 45°
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0) facing 450 (its corner 17.68 mm east of
  its centre)
- **WHEN** a stand with a round 25 mm base is added at (31, 0), and, separately, at (29, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

#### Scenario: [state.overlap#oval] An oval facing east
- **GIVEN** a 6 × 4 ft table holding only stand `A` (oval base 35 mm wide, 60 mm deep) at (0, 0) facing 900
- **WHEN** a stand with a round 25 mm base is added at (43, 0), and, separately, at (41, 0)
- **THEN** the first is added, and the second fails with `stand-overlap`

### Requirement: [state.contact] Moves and turns end short of an overlap
A move or turn may pass over other stands; only where it ends counts. If that would overlap
another stand, it SHALL end at the free step closest to the target, stepping back from the
target toward the start. A move steps along the straight line from where it was, through
whole-mm points at most 1 mm apart; a turn steps 0.1° at a time along the shorter way round.
If no step is free, nothing moves and the command still succeeds.

#### Scenario: [state.contact#touching-moves-away] A touching stand can move away
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (75, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (0, 0)
- **THEN** `A` is centred at (0, 0)

#### Scenario: [state.contact#no-room] No free step nearer the target
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (75, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (110, 0)
- **THEN** the command succeeds and `A` is still centred at (75, 0)

### Requirement: [state.rotate-stand] Turning a stand
The `stand.rotate` command SHALL turn a stand about its centre to `args.facing`, passing
through any facings in between. If its base would then be outside its on-table limits or
overlap another stand, it SHALL end at the free facing closest to the target (`state.contact`).
The centre never moves. A facing that is not an integer from 0 to 3599 SHALL fail with
`invalid-facing`; an unknown stand with `stand-not-found`.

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
- **GIVEN** a 6 × 4 ft table holding only stands `A` (rect base 40 mm wide, 20 mm deep) at (0, 0) facing 0, and
  `B` (round base, 20 mm across) at (0, 25)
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

### Requirement: [state.add-stand] Adding a stand
The `stand.add` command SHALL append `args.stand` to the stands list. It SHALL fail with
`duplicate-id` if a stand has that ID, `off-table` if the centre is outside its on-table
limits, `stand-overlap` if its base overlaps another stand, `invalid-base` if a size is not an
integer above 0, `invalid-position` or `invalid-facing` as for moves and turns.

#### Scenario: [state.add-stand#add] Add a round stand
- **GIVEN** a new game
- **WHEN** stand `A` (round base, 32 mm across) at (100, 100) facing 900 is added
- **THEN** the game has two stands, the original first and `A` second, with exactly that base,
  position and facing

#### Scenario: [state.add-stand#duplicate] Duplicate ID
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (0, 0)
- **WHEN** a stand `A` (round base, 25 mm across) at (300, 0) is added
- **THEN** it returns the error code `duplicate-id` and the game still has one stand

#### Scenario: [state.add-stand#off-table] Off the table
- **GIVEN** a new game
- **WHEN** a stand `A` (round base, 60 mm across) at (900, 0) is added (its x limit is 885)
- **THEN** it returns the error code `off-table` and the game still has one stand

#### Scenario: [state.add-stand#invalid-base] Zero-sized base
- **GIVEN** a new game
- **WHEN** a stand `A` with base `{ shape: "rect", width: 0, depth: 25 }` at (300, 0) is added
- **THEN** it returns the error code `invalid-base`

### Requirement: [state.move-group] Moving several stands as one group
The `stands.move` command SHALL move every listed stand by the offset `args.by`, keeping their
relative positions. Each axis of the offset is clamped so every listed stand stays within its
on-table limits. The group may pass over any stand; if a listed stand would end overlapping an
unlisted one, the group ends short of it (`state.contact`), stepping the offset back toward
(0, 0). Listed stands never block each other.

#### Scenario: [state.move-group#together] Two stands move together
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `B` are moved by (50, 20)
- **THEN** `A` is centred at (50, 20) and `B` at (150, 20)

#### Scenario: [state.move-group#clamp] The group stops together at the edge
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `B` are moved by (900, 0)
- **THEN** `A` is centred at (802, 0) and `B` at (902, 0)

#### Scenario: [state.move-group#contact] An unlisted stand stops the group
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `C` (25 × 25 mm rect base) at (0, 50) and `B` (round base, 25 mm
  across) at (100, 50)
- **WHEN** `A` and `C` are moved by (100, 0)
- **THEN** `A` is centred at (75, 0) and `C` at (75, 50), and `B` is still at (100, 50)

#### Scenario: [state.move-group#jump] A free offset is reached past other stands
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `C` (25 × 25 mm rect base) at (0, 50) and `B` (round base, 25 mm
  across) at (100, 50)
- **WHEN** `A` and `C` are moved by (200, 0)
- **THEN** `A` is centred at (200, 0) and `C` at (200, 50)

#### Scenario: [state.move-group#errors] Invalid groups change nothing
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** a `stands.move` by (10, 0) is applied with `standIds` [`A`, `C`], with [], with
  [`A`, `A`], and with `standIds` [`A`] but `by` (10.5, 0)
- **THEN** they return the error codes `stand-not-found`, `invalid-stand-list`,
  `invalid-stand-list` and `invalid-position` in turn, and no stand moves

### Requirement: [state.remove-stands] Removing stands
The `stands.remove` command SHALL remove every listed stand and keep the others in their
order. If any listed stand does not exist it SHALL fail with `stand-not-found`; an empty list
or a repeated ID SHALL fail with `invalid-stand-list`. A failure removes nothing.

#### Scenario: [state.remove-stands#remove] Remove two of three
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0), `B` (round base, 25 mm across) at (100, 0) and `C` (25 × 25 mm rect
  base) at (200, 0)
- **WHEN** `A` and `C` are removed
- **THEN** the game has exactly one stand, `B`

#### Scenario: [state.remove-stands#all] Remove every stand
- **GIVEN** a new game
- **WHEN** its stand is removed
- **THEN** the game has no stands, and encoding it as JSON gives
  `{"table":{"width":1829,"depth":1219},"stands":[]}`

#### Scenario: [state.remove-stands#unknown] One unknown stand
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` and `C` are removed
- **THEN** it returns the error code `stand-not-found` and the game still has `A` and `B`

### Requirement: [state.distance] Distance between footprints and to points
The distance between two stands SHALL be the shortest distance between their footprints
(`state.footprint`), with the closest point on each; from a stand to a table point, the
shortest distance from its footprint to the point. Footprints that touch or share area, and a
point on or inside a footprint, are 0 apart. Distances and points are exact within 0.01 mm.

#### Scenario: [state.distance#rect-round] Square to round, side by side
- **GIVEN** stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at
  (100, 0)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 75 mm, with closest points (12.5, 0) on `A` and (87.5, 0) on `B`, each within
  0.01 mm

#### Scenario: [state.distance#corners] Corner to corner
- **GIVEN** stands `A` and `B`, each with a 25 × 25 mm rect base facing 0, at (0, 0) and
  (100, 100)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 106.066 mm (75·√2) within 0.01 mm, with closest points (12.5, 12.5) on `A` and
  (87.5, 87.5) on `B`

#### Scenario: [state.distance#touching] Touching bases
- **GIVEN** stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at
  (25, 0)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 0 within 0.01 mm

#### Scenario: [state.distance#turned-rect] A square turned 45° to a point
- **GIVEN** stand `A` (25 × 25 mm rect base) at (0, 0) facing 450
- **WHEN** the distance from `A` to the point (50, 0) is computed
- **THEN** it is 32.322 mm (50 − 12.5·√2) within 0.01 mm, with the closest point on `A` at
  (17.678, 0)

#### Scenario: [state.distance#oval] An oval facing east to a point
- **GIVEN** stand `A` (oval base 35 mm wide, 60 mm deep) at (0, 0) facing 900
- **WHEN** the distances from `A` to the points (0, 50) and (80, 0) are computed
- **THEN** they are 32.5 mm, with the closest point (0, 17.5), and 50 mm, with the closest
  point (30, 0), each within 0.01 mm

#### Scenario: [state.distance#inside] A point inside a base
- **GIVEN** stand `A` (25 × 25 mm rect base) at (0, 0)
- **WHEN** the distance from `A` to the point (5, 5) is computed
- **THEN** it is 0, and the closest point on `A` is (5, 5)
