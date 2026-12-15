# Spec Delta

## MODIFIED Requirements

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

### Requirement: [state.move-stand] Moving a stand keeps its base on the table
The `stand.move` command SHALL place the stand's centre at `args.to`, clamped per axis to the
stand's on-table limits at its facing (`state.on-table`). If the base would overlap another
stand there, the stand SHALL instead stop where it first touches it on the way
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

#### Scenario: [state.move-stand#contact] A blocked target stops at contact
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (100, 0)
- **THEN** `A` is centred at (75, 0), touching `B`, and `B` is still at (100, 0)

#### Scenario: [state.move-stand#clamp-then-contact] Clamped target that is blocked
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at (895, 0)
- **WHEN** `A` is moved to (2000, 0)
- **THEN** `A` is centred at (870, 0), touching `B`

## ADDED Requirements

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

### Requirement: [state.trig] Sines and cosines of facings are exact and the same everywhere
The game state's geometry SHALL take the sine and cosine of a facing `f` (0–3599 tenths of a
degree) from a fixed table holding, for each `f`, the IEEE 754 double nearest to the exact
value of sin(f/10°) and cos(f/10°), with every zero stored as 0, not −0. Every browser
therefore computes the same geometry.

#### Scenario: [state.trig#exact] Values at notable facings
- **WHEN** the sine and cosine of facings 0, 300, 450, 600, 900, 1800 and 2700 are read
- **THEN** they are exactly: sin 0 = 0, cos 0 = 1; sin 300 = 0.5; sin 450 = cos 450 =
  0.7071067811865476; sin 600 = 0.8660254037844386, cos 600 = 0.5; sin 900 = 1, cos 900 = 0;
  sin 1800 = 0, cos 1800 = −1; sin 2700 = −1, cos 2700 = 0
- **AND** none of these zeros is −0

#### Scenario: [state.trig#symmetry] Symmetries hold exactly
- **WHEN** every facing `f` from 0 to 3599 is checked
- **THEN** sin `f` equals cos `(f + 2700) mod 3600` exactly
- **AND** sin `(f + 1800) mod 3600` equals −(sin `f`) exactly, except that both are 0 when
  either is

#### Scenario: [state.trig#accuracy] Close to the engine's own sine
- **WHEN** every facing `f` from 0 to 3599 is checked
- **THEN** sin `f` differs from `Math.sin(f × π / 1800)` by at most 4 × 10⁻¹⁵, and cos `f`
  from `Math.cos(f × π / 1800)` by the same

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

### Requirement: [state.contact] Moves and turns stop at contact
When a move or turn would end with a stand overlapping another, it SHALL stop at the last step
that overlaps nothing, before the first step that would. A move steps along the straight line
from where it is, through whole-mm points at most 1 mm apart. A turn steps 0.1° at a time the
shorter way round, clockwise when exactly 180°. If the first step already overlaps, nothing
moves and the command still succeeds.

#### Scenario: [state.contact#touching-moves-away] A touching stand can move away
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (75, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (0, 0)
- **THEN** `A` is centred at (0, 0)

#### Scenario: [state.contact#no-room] Blocked at once
- **GIVEN** a 6 × 4 ft table holding only stands `A` (25 × 25 mm rect base) at (75, 0) and `B` (round base, 25 mm across) at (100, 0)
- **WHEN** `A` is moved to (110, 0)
- **THEN** the command succeeds and `A` is still centred at (75, 0)

### Requirement: [state.rotate-stand] Turning a stand
The `stand.rotate` command SHALL turn a stand about its centre to `args.facing`. If its base
would then be outside its on-table limits or overlap another stand, it SHALL stop at the last
facing before that, stepping as `state.contact` says. The centre never moves. A facing that is
not an integer from 0 to 3599 SHALL fail with `invalid-facing`; an unknown stand with
`stand-not-found`.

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

#### Scenario: [state.rotate-stand#half-turn] A half turn goes clockwise
- **GIVEN** a 6 × 4 ft table holding only stand `A` (25 × 25 mm rect base) at (902, 0) facing 0
- **WHEN** `A` is turned to facing 1800
- **THEN** `A` faces 23

#### Scenario: [state.rotate-stand#contact] Stopped by another stand
- **GIVEN** a 6 × 4 ft table holding only stands `A` (rect base 40 mm wide, 20 mm deep) at (0, 0) facing 0, and
  `B` (round base, 20 mm across) at (0, 25)
- **WHEN** `A` is turned to facing 900
- **THEN** `A` faces a value from 368 to 372 (they touch at about 36.87°)
- **AND** `A` and `B` do not overlap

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
on-table limits. Listed stands never block each other; if one would overlap an unlisted stand,
the group stops at contact (`state.contact`), stepping the offset from (0, 0).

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
