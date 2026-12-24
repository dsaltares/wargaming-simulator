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
A game state SHALL be exactly, in order: `table`, `{ width, depth, mat }`, sizes over
0, `mat` (`mat.catalog`); `terrain` (`terrain.piece`); `stands`, each
`{ id, base, position: { x, y }, facing, wounds?, troop?, camp? }` (`state.bases`,
`token.wounds`, `troop.state`, `camp.state`), `facing` 0–3599 in 0.1°; `units`
(`state.unit-shape`); `rolls` (`dice.state`); optionally `loose.state`, `deploy.state`,
`player.state`, `battle.state`, `army.state`, `pack.state`. Else `invalid-shape` at that path.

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

### Requirement: [state.command-model] A command is a type and typed arguments
A command SHALL be exactly `type`, `<entity>.<verb>`, and `args`, shaped
by it. Stands: `stand.move` `{ standId, to: { x, y }
}`, `stand.rotate` `{ standId, facing }`, `stands.move` `{ standIds, by: { x, y } }` and
`stands.remove` `{ standIds }`. Others: unit (`state.unit-commands`), dice
(`dice.commands`), table (`state.set-mat`, `setup.command`, `clip.command`), terrain, token
(`token.commands`), loose (`loose.commands`), `troop.command`, `player.commands`,
`battle.command`, `army.commands`.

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

### Requirement: [state.integers] Stored numbers are whole, positions to 0.1 mm
Every length SHALL be a whole number of mm and every angle of tenths of a degree. Positions (a
stand's `position`, `stand.move`'s `to`, the `by` of `stands.move` and `units.move`) SHALL be
multiples of 0.1 mm: numbers v equal to `Math.round(v × 10) / 10`. A computed length is rounded
with `Math.round` (halves up, toward +∞), a computed position to 0.1 mm as
`Math.round(v × 10) / 10`, and −0 is stored as 0, so peers in any browser hold identical states.

#### Scenario: [state.integers#non-integer-command] Fractional target is rejected
- **GIVEN** a new game
- **WHEN** a `stand.move` command moves its stand to (300.45, 0), finer than 0.1 mm
- **THEN** it returns the error code `invalid-position` and the stand stays at (0, 0)

#### Scenario: [state.integers#decode] Fractional values don't decode
- **WHEN** the default-game JSON with the stand's position `{"x":12.55,"y":0}` is decoded as a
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

#### Scenario: [state.integers#tenths] Positions keep tenths of a millimetre
- **GIVEN** a new game
- **WHEN** a `stand.move` command moves its stand to (300.4, -0.1)
- **THEN** the stand is centred at (300.4, -0.1)
- **AND** the state encodes its position as `{"x":300.4,"y":-0.1}`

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
new state or an error, and it never modifies the state it was given. Within a game there SHALL
be no other way to change the game state, except undo and redo, which only move between states
that commands produced (`history.undo`, `history.redo`). Loading a file or starting a new game
replaces the whole game (`file.load`, `file.new-game`).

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

### Requirement: [state.command-errors] Invalid commands are rejected without effect
A command that cannot be applied SHALL return an error with a stable code and leave the state
unchanged. Moving a stand that does not exist SHALL fail with `stand-not-found`; a position
that is not a pair of multiples of 0.1 mm (`state.integers`) SHALL fail with
`invalid-position`.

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
A stand's base SHALL be tagged by `shape` and be exactly one of `{ shape: "rect", width, depth
}`, `{ shape: "round", diameter }` or `{ shape: "oval", width, depth }`, with every size an
integer greater than 0, in mm. `width` runs across the stand's front, `depth` from front to
back.

#### Scenario: [state.bases#shapes] Round and oval bases decode
- **WHEN** the text
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"round","diameter":32},"position":{"x":0,"y":0},"facing":0},{"id":"BBBBBBBBBBBBBBBBBBBBB","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":0},"facing":900}],"units":[{"id":"UUUUUUUUUUUUUUUUUUUUU","name":"Unit","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA","BBBBBBBBBBBBBBBBBBBBB"]}],"rolls":[]}`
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

### Requirement: [state.contact] Moves and turns end short of an overlap
A move or turn may pass over other stands; only where it ends counts. If that would overlap
another stand, it SHALL end at the free step closest to the target, stepping back from the
target toward the start. A move steps along the straight line from where it was, through
points at most 1 mm apart, each offset from the start rounded to 0.1 mm (`state.integers`); a turn steps 0.1° at a time along the shorter way round.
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
  [`A`, `A`], and with `standIds` [`A`] but `by` (10.55, 0)
- **THEN** they return the error codes `stand-not-found`, `invalid-stand-list`,
  `invalid-stand-list` and `invalid-position` in turn, and no stand moves

#### Scenario: [state.move-group#close-order] Regiment stands can't move as loose stands
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` and `S2` are moved by (10, 0)
- **THEN** it returns the error code `stand-in-close-order` and no stand moves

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
  `{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[],"units":[],"rolls":[]}`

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

### Requirement: [state.unit-shape] A unit has a name, a formation and stands
A unit SHALL be exactly `{ id, name, formation, standIds, tokens?, player? }`
(`token.unit-tokens`, `player.unit`): `id` is an entity ID; `name` is 1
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

### Requirement: [state.refill] A close-order unit refills gaps from the rear
When stands leave a close-order unit, the stands left SHALL keep their slots, with slot 0 where
it was. Then each empty slot, in slot order, is filled by the one-slot stand (`state.slot-span`)
in the last slot held by a one-slot stand, if that slot is later. Stands of larger spans never
move to fill a gap. The unit's `standIds` are then its stands in order of their front-left
slot, and it is laid out again (`state.relayout`).

#### Scenario: [state.refill#order] Gaps fill front to back
- **GIVEN** a close-order unit with 2 files of 25 × 25 mm rect stands `A` to `E` facing 0, with
  `A` at (0, 0)
- **WHEN** `A` and `C` leave it
- **THEN** its `standIds` are `E`, `B`, `D`, at (0, 0), (25, 0) and (0, -25)

#### Scenario: [state.refill#mixed] Losing the monster
- **GIVEN** the unit of `state.packing#monster`
- **WHEN** `M` leaves it
- **THEN** its `standIds` are `A`, `D`, `C`, `B`, at (0, 0), (20, 0), (40, 0) and (0, -20)

#### Scenario: [state.refill#big-stays] A bigger stand doesn't fill the gap
- **GIVEN** the unit of `state.packing#monster`
- **WHEN** `A` leaves it
- **THEN** its `standIds` are `D`, `M`, `B`, `C`, with `D` at (0, 0) and `M` still at (30, -10)

### Requirement: [state.close-order] A close-order unit is a block of ranks and files
Every stand of a close-order unit SHALL have the same facing and sit at the centre of its block
of slots (`state.packing`, `state.slot-centre`), with slots sized as `state.slot-size` says and
its stands' bases fitting them (`state.slot-span`). Two or more such stands are *held in close
order*. Decoding fails with `invalid-shape` at `units.<i>.formation` for a base that doesn't
fit, or at a stray stand's `position` or `facing`.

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
  (0, 0) and a 30 × 30 mm rect stand at (28, 0), both facing 0, is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `units.0.formation` (the
  30 mm base is larger than the 25 mm slot but not twice it)

#### Scenario: [state.close-order#smaller] A smaller base sits centred in its slot
- **GIVEN** a close-order unit with 3 files of 25 × 25 mm rect stands `A` and `B` and a round
  20 mm stand `C`, in that order, facing 0, with `A` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `C` is at (50, 0), the centre of the third slot

### Requirement: [state.slot-centre] Where a slot is
With the slot size `w` × `d` (`state.slot-size`), the unit's facing `f`, forward
F = (sin f, cos f) and right R = (cos f, −sin f) (`state.trig`), slot `i`'s centre SHALL be
P₀ + file·w·R − rank·d·F, and a block's centre the mean of its slots' centres, rounded per axis
to 0.1 mm (`state.integers`), −0 stored as 0. P₀, slot 0's centre, is the centre of the stand in slot 0
less its block's offset from slot 0's centre, unrounded.

#### Scenario: [state.slot-centre#east] Facing east
- **GIVEN** a close-order unit with 2 files of three 40 × 20 mm rect stands `A`, `B` and `C`
  facing 900, with `A` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `A`, `B` and `C` are at (0, 0), (0, -40) and (-20, 0)

#### Scenario: [state.slot-centre#rounded] Slots are rounded to whole mm
- **GIVEN** a close-order unit with 2 files of two 25 × 25 mm rect stands `A` and `B` facing
  450, with `A` at (0, 0)
- **WHEN** the slot centres are computed
- **THEN** `B` is at (17.7, -17.7) (25·cos 45° = 17.678 mm, rounded)

#### Scenario: [state.slot-centre#block-first] A block in slot 0
- **GIVEN** a close-order unit with 3 files of a 40 × 40 mm rect stand `M` at (10, -10) and
  20 × 20 mm rect stands `A` and `B`, in that order, facing 0
- **WHEN** the slot centres are computed
- **THEN** `A` is at (40, 0) and `B` at (40, -20) (P₀ is (0, 0))

#### Scenario: [state.slot-centre#flush] A two-slot base lines up with its neighbours
- **GIVEN** a close-order unit with 2 files of a 25 × 25 mm rect stand `A` at (0, 0), a
  50 × 25 mm rect stand `B` and a 25 × 25 mm rect stand `C`, in that order, facing 0
- **WHEN** the slot centres are computed
- **THEN** `C` is at (25, 0) and `B` at (12.5, -25): `B`'s front runs from x = -12.5 to 37.5,
  exactly behind `A` and `C`

### Requirement: [state.unit-centre] A unit has a centre and a facing
A close-order unit's centre SHALL be the centre of the rectangle covering the slots its stands
take, not rounded: P₀ + (n − 1)·w/2·R − (r − 1)·d/2·F, where `n` is the number of files and
`r` the number of ranks that rectangle covers, and P₀, `w`, `d`, F and R are as in
`state.slot-centre`. Its facing is its stands' facing. A skirmish unit's centre SHALL be the
mean of its stands' centres, and its facing the facing of the first stand in `standIds`.

#### Scenario: [state.unit-centre#close-order] Centre of a block with a short rear rank
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its centre is computed
- **THEN** it is (25, -25)

#### Scenario: [state.unit-centre#skirmish] Centre of a skirmish unit
- **GIVEN** a skirmish unit of stands at (0, 0) facing 900, (40, 0) facing 0 and (80, 30)
  facing 0
- **WHEN** its centre and facing are computed
- **THEN** its centre is (40, 10) and its facing is 900

#### Scenario: [state.unit-centre#mixed] Centre of a block with a gap
- **GIVEN** the unit of `state.packing#gap`
- **WHEN** its centre is computed
- **THEN** it is (10, -20): the block covers 2 files and 3 ranks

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
`invalid-formation` for a name or formation that breaks `state.unit-shape`; `base-misfit` for a
base that doesn't fit close order (`state.slot-span`); `formation-mismatch` for stands off
their slots; `off-table`; `stand-overlap`; and `invalid-base`, `invalid-position` or
`invalid-facing` as for stands.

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
  stand's ID, and with a 25 × 25 mm stand and a 30 × 30 mm stand in close order with 2 files
- **THEN** they return `invalid-name`, `invalid-formation`, `duplicate-id` and `base-misfit` in
  turn, and the game still has one unit

### Requirement: [state.move-units] Moving units
The `units.move` command SHALL move every stand of every listed unit by `args.by`, as
`stands.move` moves a group (`state.move-group`), with the listed units' stands never blocking
each other. A close-order unit keeps its layout exactly, as every stand moves by the same
offset. It SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, and `invalid-position` for an offset that is not two multiples of
0.1 mm (`state.integers`).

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
0.1° at a time the shorter way round; each stand's facing turns by the same Δ. A close-order
unit turns its first stand's centre (`state.turn-point`) and lays the rest out from it; a skirmish unit turns each stand's centre. If a stand would end off the table or on
another unit's stand, the unit ends at the free step closest to the target (`state.contact`).
Errors are `invalid-facing` and `unit-not-found`.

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
the result is rounded per axis to 0.1 mm (`state.integers`), −0 stored as 0.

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

### Requirement: [state.group-errors] Why grouping fails
`unit.group` SHALL fail, changing nothing, with `duplicate-id` if the unit's ID is in use,
`stand-not-found` for an unknown stand, `invalid-stand-list` for an empty or repeated list,
`invalid-name` or `invalid-formation` as in `state.unit-shape`, `base-misfit` for a base that
doesn't fit close order (`state.slot-span`), and `no-room` (`state.placement`).

#### Scenario: [state.group-errors#codes] Invalid groups change nothing
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B`
  (30 × 30 mm rect base) at (100, 0)
- **WHEN** `A` and `B` are grouped in close order, and, separately, `A` and an unknown stand
  are grouped in skirmish
- **THEN** they return `base-misfit` and `stand-not-found`, and the game still has two units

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
`unit.formation` SHALL set a unit's formation. Into skirmish, no stand moves unless `stagger`
is given; then the stands are laid out staggered with `stagger` files at the unit's old centre
and facing (`state.stagger`). Into close order the first stand keeps its position and facing
and the rest are laid out from it. A unit whose stands move is placed as `state.placement`
says. Errors: `base-misfit`, `invalid-formation` (also `stagger` with close order),
`unit-not-found`, `no-room`.

#### Scenario: [state.set-formation#to-skirmish] A regiment breaks into skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its formation is set to skirmish with `chain` 25 and `spread` 229, without `stagger`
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

#### Scenario: [state.set-formation#stagger] A regiment spreads out into skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout` (centre (25, -25))
- **WHEN** its formation is set to skirmish with `chain` 25 and `spread` 229 and `stagger` 3
- **THEN** `S1` to `S7` are at (-12, -6.7), (25, -6.7), (62, -6.7), (-30.5, -38.7),
  (6.5, -38.7), (43.5, -38.7) and (80.5, -38.7), all facing 0, and the unit is a skirmish unit

#### Scenario: [state.set-formation#stagger-close-order] Stagger needs skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its formation is set to close order with 3 files and `stagger` 3
- **THEN** it returns the error code `invalid-formation` and nothing changes

### Requirement: [state.slot-size] A regiment's slots are the size of its most common base
A close-order unit's slot width `w` and depth `d` SHALL be the width and depth of its most
common base footprint, where a round base counts as its diameter both ways and bases are
counted by width and depth alone. A tie goes to the footprint of the stand that comes first in
`standIds`.

#### Scenario: [state.slot-size#most-common] The most common base wins
- **GIVEN** a close-order unit whose stands, in order, have a 40 × 40 mm rect base, two 20 × 20
  mm rect bases and a round 20 mm base
- **WHEN** its slot size is computed
- **THEN** it is 20 × 20 mm (three footprints of 20 × 20 against one of 40 × 40)

#### Scenario: [state.slot-size#tie] A tie goes to the first stand
- **GIVEN** a close-order unit whose stands, in order, have a 20 × 20 mm and a 40 × 40 mm rect
  base
- **WHEN** its slot size is computed
- **THEN** it is 20 × 20 mm

### Requirement: [state.slot-span] A base takes one slot or a block of slots
Along each axis, a base SHALL take k slots when its size is exactly k times the slot's (k ≥ 1),
and 1 slot when it is smaller. Its span is that many files across and ranks deep. A base larger
than the slot but not a whole multiple of it, or more slots across than the unit's `files`,
does not fit: decoding fails with `invalid-shape` at `units.<i>.formation`, and a command that
would make such a unit fails with `base-misfit`.

#### Scenario: [state.slot-span#spans] Spans in 20 mm slots
- **GIVEN** slots of 20 × 20 mm
- **WHEN** the spans of these bases are computed: 40 × 40 mm rect, 20 × 40 mm rect, round 15 mm,
  oval 20 × 40 mm (width × depth), round 40 mm and 30 × 30 mm rect
- **THEN** they are 2 × 2, 1 × 2, 1 × 1, 1 × 2 and 2 × 2 (files × ranks), and the last does not
  fit

#### Scenario: [state.slot-span#too-wide] A base wider than the files
- **GIVEN** a game with 20 × 20 mm rect stands `A` at (0, 0) and `B` at (100, 0) and a 40 ×
  40 mm rect stand `M` at (200, 0), each alone in a skirmish unit
- **WHEN** they are grouped as a close-order unit with 1 file
- **THEN** it returns the error code `base-misfit` and nothing changes

### Requirement: [state.packing] Stands take the first free block of slots
In `standIds` order, each stand of a close-order unit SHALL take the first block of its span,
by the slot number of the block's front-left slot, that lies within `files` files and holds no
slot already taken. Slot `i` is in rank ⌊i / `files`⌋ (0 at the front) and file `i` mod
`files` (0 leftmost, seen from behind). The stand's centre is its block's centre
(`state.slot-centre`). A slot no stand takes stays empty.

#### Scenario: [state.packing#monster] A monster in the front rank
- **GIVEN** a close-order unit with 3 files, slots of 20 × 20 mm and stands `A`, `M`, `B`, `C`
  and `D` in that order, facing 0, where `M` has a 40 × 40 mm rect base and the rest 20 × 20 mm,
  with `A` at (0, 0)
- **WHEN** the stands are laid out
- **THEN** `A`, `M`, `B`, `C` and `D` are at (0, 0), (30, -10), (0, -20), (0, -40) and
  (20, -40)

#### Scenario: [state.packing#gap] A block that doesn't fit leaves a gap
- **GIVEN** a close-order unit with 2 files of a 20 × 20 mm rect stand `A` at (0, 0) and a
  40 × 40 mm rect stand `M`, in that order, facing 0
- **WHEN** the stands are laid out
- **THEN** `M` is at (10, -30) and the slot at the right of `A` is empty

#### Scenario: [state.packing#decode] A mixed regiment decodes
- **WHEN** a 6 × 4 ft table holding only the unit of `state.packing#monster`, with its stands at
  those positions, is decoded as a game state
- **THEN** it decodes successfully

### Requirement: [state.stagger] A staggered layout
A staggered layout with F files SHALL place a unit's stands, in `standIds` order, in rows from
front to back of F and F + 1 stands in turn, a short last row filling from the left. With
`w` and `d` the largest footprint width and depth among the stands and `g` = ⌊chain / 2⌋, a
row's centres are `p` = w + g apart, a row of F + 1 starts p / 2 left of a row of F, and rows
are max(d, round((d + g)·√3 / 2)) apart. Every stand takes the layout's facing.

#### Scenario: [state.stagger#files] Rows of 2 and 3
- **GIVEN** five round 25 mm stands, chain 25 mm, 2 files, facing 0, centred on (0, 0)
- **WHEN** they are laid out staggered
- **THEN** they are at (-18.5, 19.2), (18.5, 19.2), (-37, -12.8), (0, -12.8) and (37, -12.8)

### Requirement: [state.stagger-place] Where a staggered layout goes
A staggered layout centred on a point C at facing f SHALL take each stand's offset from the
mean of the layout's centres, with the front row toward forward, turn it by f as
`state.turn-point` says but without rounding, add it to C, and round the result per axis to
0.1 mm (`state.integers`), −0 stored as 0.

#### Scenario: [state.stagger-place#turned] A layout facing east
- **GIVEN** three round 25 mm stands, chain 25 mm, 1 file, facing 900, centred on (0, 0)
- **WHEN** they are laid out staggered
- **THEN** they are at (21.3, 0), (-10.7, 18.5) and (-10.7, -18.5), all facing 900: the front stand to
  the east, the row of two behind it

### Requirement: [state.swap] Swapping two stands of a regiment
The `unit.swap` command `{ unitId, a, b }` SHALL swap stands `a` and `b` in a close-order unit's
`standIds`, then lay the unit out again from where slot 0 was (`state.relayout`) and place it as
`state.placement` says. It SHALL fail, changing nothing, with `unit-not-found`,
`stand-not-in-unit` for a stand not in the unit, `invalid-stand-list` when `a` equals `b`,
`not-close-order` for a skirmish unit, and `no-room`.

#### Scenario: [state.swap#swap] Swapping two stands of the same base
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` and `S5` are swapped
- **THEN** its `standIds` are `S5`, `S2`, `S3`, `S4`, `S1`, `S6`, `S7`, with `S5` at (0, 0),
  `S1` at (25, -25) and every other stand where it was

#### Scenario: [state.swap#mixed] Swapping a monster to the front
- **GIVEN** the unit of `state.packing#monster`
- **WHEN** `A` and `M` are swapped
- **THEN** `M`, `A`, `B`, `C` and `D` are at (10, -10), (40, 0), (40, -20), (0, -40) and
  (20, -40)

#### Scenario: [state.swap#errors] Invalid swaps change nothing
- **GIVEN** the 7-stand regiment of `state.close-order#layout` and a skirmish unit of round
  25 mm stands `B` at (200, 0) and `C` at (240, 0)
- **WHEN** `unit.swap` is applied with an unknown unit, on the regiment with `S1` and `B`, on
  the regiment with `S1` twice, and on the skirmish unit with `B` and `C`
- **THEN** they return `unit-not-found`, `stand-not-in-unit`, `invalid-stand-list` and
  `not-close-order` in turn, and no stand has moved

### Requirement: [state.relayout] Laying a regiment out again keeps slot 0
When a command re-lays a close-order unit after its stand order changes, slot 0's centre SHALL
stay where it was: the new first stand is placed at its block's centre from that point, rounded
per axis to 0.1 mm (`state.integers`), and the other stands are then laid out from the new first stand
(`state.slot-centre`).

#### Scenario: [state.relayout#anchor] The new front-left stand takes slot 0
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` and `S3` are swapped
- **THEN** `S3` is at (0, 0) and `S1` at (50, 0)

### Requirement: [state.stagger-arg] The stagger argument
`unit.formation`'s `stagger`, when present, SHALL be a whole number from 1 to 100; otherwise the
command fails to decode with `invalid-shape` at `args.stagger`.

#### Scenario: [state.stagger-arg#range] Stagger out of range
- **WHEN** the `unit.formation` command of `state.unit-commands#json` with `stagger` 3 is decoded
  with `stagger` 0, and with `stagger` 2.5
- **THEN** each fails with the error code `invalid-shape` and the path `args.stagger`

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

### Requirement: [state.wheel-frame] The rectangle a wheel turns about
For units that all face f (`state.unit-centre`), with F and R as in `state.slot-centre`, the
wheel frame SHALL be the rectangle around every footprint of their stands with sides along F
and R: left and right at the least and greatest extent along R, front and rear at the greatest
and least extent along F. Its front-left and front-right corners are the `left` and `right`
pivots, not rounded, and its width is the distance between them.

#### Scenario: [state.wheel-frame#regiment] Frame of a regiment with a short rear rank
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (-12.5, 12.5),
  (62.5, 12.5), (-12.5, -62.5) and (62.5, -62.5), and its width is 75 mm

#### Scenario: [state.wheel-frame#turned] Frame of a stand facing east
- **GIVEN** a one-stand unit whose rect base is 25 mm wide and 50 mm deep, at (0, 0) facing 900
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (25, 12.5),
  (25, -12.5), (-25, 12.5) and (-25, -12.5), and its width is 25 mm

#### Scenario: [state.wheel-frame#group] Frame of two units side by side
- **GIVEN** two close-order units with 3 files of 25 × 25 mm rect stands facing 0: `U1` of
  stands at (0, 0), (25, 0) and (50, 0), and `U2` of stands at (100, 0), (125, 0) and (150, 0)
- **WHEN** the wheel frame of both is computed
- **THEN** its front-left and front-right corners are (-12.5, 12.5) and (162.5, 12.5), and its
  width is 175 mm

#### Scenario: [state.wheel-frame#round] Frame of a skirmish unit
- **GIVEN** a skirmish unit of round 25 mm stands at (0, 0) and (100, 0), both facing 0
- **WHEN** its wheel frame is computed
- **THEN** its front-left, front-right, rear-left and rear-right corners are (-12.5, 12.5),
  (112.5, 12.5), (-12.5, -12.5) and (112.5, -12.5)

### Requirement: [state.wheel-units] Wheeling units
`units.wheel` SHALL turn every listed unit together by `args.turn` tenths of a degree, positive
clockwise, about the `args.pivot` corner (`left` or `right`) of their wheel frame. Each stand's
facing turns by the same Δ; a close-order unit turns its first stand's centre
(`state.turn-point`) and lays the rest out from it, and a skirmish unit turns each stand's
centre. Listed stands never block each other; a wheel ends at the free step closest to the
target (`state.contact`).

#### Scenario: [state.wheel-units#right] A rank wheels about its right front corner
- **GIVEN** a close-order unit with 3 files of 25 × 25 mm rect stands `A`, `B` and `C` facing
  0, at (0, 0), (25, 0) and (50, 0)
- **WHEN** it is wheeled about its `right` pivot by 900
- **THEN** `A`, `B` and `C` are at (50, 75), (50, 50) and (50, 25), each facing 900

#### Scenario: [state.wheel-units#left] A rank wheels back about its left front corner
- **GIVEN** the rank of `state.wheel-units#right`
- **WHEN** it is wheeled about its `left` pivot by -900
- **THEN** `A`, `B` and `C` are at (0, 25), (0, 50) and (0, 75), each facing 2700

#### Scenario: [state.wheel-units#skirmish] A skirmish unit wheels as one
- **GIVEN** a skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (100, 0), both
  facing 0
- **WHEN** it is wheeled about its `left` pivot by 900
- **THEN** `A` is at (-25, 0) and `B` at (-25, -100), both facing 900

#### Scenario: [state.wheel-units#group] Two units wheel as one line
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`
- **WHEN** both are wheeled about their `right` pivot by 900
- **THEN** `U1`'s stands are at (150, 175), (150, 150) and (150, 125), and `U2`'s at (150, 75),
  (150, 50) and (150, 25), all facing 900

#### Scenario: [state.wheel-units#edge] A wheel stops at the table edge
- **GIVEN** a new game whose only stand is moved to (902, 0), touching the east edge
- **WHEN** its unit is wheeled about its `right` pivot by 1350
- **THEN** the command succeeds and the stand faces a value from 900 to 925 (its base meets the
  edge at 90°; the on-table limits are rounded), with its base on the table
  (`state.on-table`)

#### Scenario: [state.wheel-units#history] A wheel is one step of history
- **GIVEN** the rank of `state.wheel-units#right`, wheeled as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** `A`, `B` and `C` are back at (0, 0), (25, 0) and (50, 0) facing 0, then again at
  (50, 75), (50, 50) and (50, 25) facing 900

### Requirement: [state.wheel-errors] Why wheeling fails
`units.wheel` SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, `invalid-turn` for a turn that is not a whole number from -1800 to
1800, and `facings-differ` when the listed units do not all have the same facing
(`state.unit-centre`).

#### Scenario: [state.wheel-errors#codes] Invalid wheels change nothing
- **GIVEN** a new game, and a second one-stand unit `U2` whose 25 × 25 mm stand is at (200, 0)
  facing 900
- **WHEN** `units.wheel` about the `left` pivot is applied with an unknown unit ID and turn 100,
  with an empty list, with the new game's unit listed twice, with turn 1801, with turn 12.5,
  and with both units and turn 100
- **THEN** they return `unit-not-found`, `invalid-unit-list`, `invalid-unit-list`,
  `invalid-turn`, `invalid-turn` and `facings-differ` in turn, and both stands are unchanged

### Requirement: [state.turn-aligned] Turned and wheeled units stay aligned
After `unit.rotate`, `units.wheel` or `units.turn`, each close-order unit's first stand and
every skirmish stand SHALL lie within 0.05 mm per axis of its exact turned centre
(`state.turn-point` before rounding), and every other close-order stand within 0.05 mm per axis
of its exact centre laid out from the first stand (`state.slot-centre` before rounding).
Neighbours in a regiment are then in line to within 0.1 mm per axis, however often it is turned.

#### Scenario: [state.turn-aligned#wheel] A rank wheeled 30° keeps tenths
- **GIVEN** the rank of `state.wheel-units#right`
- **WHEN** it is wheeled about its `right` pivot by 300
- **THEN** `A`, `B` and `C` are at (2.1, 32.9), (23.8, 20.4) and (45.4, 7.9), each facing 300
  (`B` and `C` are 25 mm and 50 mm from `A` along R = (0.866, -0.5), to within 0.05 mm)

#### Scenario: [state.turn-aligned#sweep] Every turn leaves the regiment in line
- **GIVEN** a close-order unit with 5 files of ten 25 × 25 mm rect stands facing 0: `S1` to `S5`
  at (0, 0), (25, 0), (50, 0), (75, 0) and (100, 0), and `S6` to `S10` 25 mm behind them
- **WHEN**, each time from that start, it is wheeled about its `right` pivot by every turn from
  -1800 to 1800, turned with `units.turn` by every turn from -1800 to 1800, and turned with
  `unit.rotate` to every facing from 0 to 3599
- **THEN** after each, every stand's offset from its left neighbour is 25 mm along R, and from
  the stand in front of it 25 mm along -F, each within 0.1 mm per axis

#### Scenario: [state.turn-aligned#repeat] Wheeling again and again doesn't drift
- **GIVEN** the unit of `state.turn-aligned#sweep`
- **WHEN** it is wheeled about its `left` pivot by 77, 36 times in a row
- **THEN** after every wheel its stands are in line as `state.turn-aligned#sweep` says, and
  after the last one they all face 2772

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

### Requirement: [state.turn-units] Turning units together about their centre
`units.turn` SHALL turn every listed unit together by `args.turn` tenths of a degree, positive
clockwise, about the centre of their wheel frame (`state.wheel-frame`): the mean of its four
corners, not rounded. Stands turn as in `units.wheel` (`state.wheel-units`): listed stands
never block each other, and a turn ends at the free step closest to the target
(`state.contact`).

#### Scenario: [state.turn-units#group] Two units side by side turn a quarter
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group` (frame centre (75, 0))
- **WHEN** both are turned by 900
- **THEN** `U1`'s stands are at (75, 75), (75, 50) and (75, 25), and `U2`'s at (75, -25),
  (75, -50) and (75, -75), all facing 900

#### Scenario: [state.turn-units#half] A half turn swaps the line in place
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`
- **WHEN** both are turned by 1800
- **THEN** `U1`'s stands are at (150, 0), (125, 0) and (100, 0), and `U2`'s at (50, 0),
  (25, 0) and (0, 0), all facing 1800

#### Scenario: [state.turn-units#column] A column of two ranks turns left
- **GIVEN** two close-order units with 3 files of 25 × 25 mm rect stands facing 0: `U1` of
  stands at (0, 0), (25, 0) and (50, 0), and `U3` of stands at (0, -25), (25, -25) and
  (50, -25) (frame centre (25, -12.5))
- **WHEN** both are turned by -900
- **THEN** `U1`'s stands are at (12.5, -37.5), (12.5, -12.5) and (12.5, 12.5), and `U3`'s at
  (37.5, -37.5), (37.5, -12.5) and (37.5, 12.5), all facing 2700

#### Scenario: [state.turn-units#contact] Stopped by another unit
- **GIVEN** the units `U1` and `U2` of `state.wheel-frame#group`, and a one-stand unit whose
  round 25 mm stand is at (75, 40)
- **WHEN** `U1` and `U2` are turned by 900
- **THEN** the command succeeds, `U1` and `U2` face the same value from 1 to 899, and none of
  their stands overlaps the round stand

#### Scenario: [state.turn-units#history] A turn is one step of history
- **GIVEN** the units of `state.turn-units#group`, turned as that scenario says
- **WHEN** the store's `undo` is called, then `redo`
- **THEN** the stands are back at (0, 0), (25, 0), (50, 0), (100, 0), (125, 0) and (150, 0)
  facing 0, then again where `state.turn-units#group` puts them

### Requirement: [state.turn-units-errors] Why turning units fails
`units.turn` SHALL fail with `unit-not-found` for an unknown unit, `invalid-unit-list` for an
empty list or a repeated ID, `invalid-turn` for a turn that is not a whole number from -1800 to
1800, and `facings-differ` when the listed units do not all have the same facing
(`state.unit-centre`). A failure changes nothing.

#### Scenario: [state.turn-units-errors#codes] Invalid turns change nothing
- **GIVEN** a new game, and a second one-stand unit `U2` whose 25 × 25 mm stand is at (200, 0)
  facing 900
- **WHEN** `units.turn` is applied with an unknown unit ID and turn 100, with an empty list,
  with the new game's unit listed twice, with turn 1801, with turn 12.5, and with both units
  and turn 100
- **THEN** they return `unit-not-found`, `invalid-unit-list`, `invalid-unit-list`,
  `invalid-turn`, `invalid-turn` and `facings-differ` in turn, and both stands are unchanged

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
