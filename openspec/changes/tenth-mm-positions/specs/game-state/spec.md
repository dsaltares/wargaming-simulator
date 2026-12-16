## RENAMED Requirements

- FROM: `### Requirement: [state.integers] All stored numbers are integers`
- TO: `### Requirement: [state.integers] Stored numbers are whole, positions to 0.1 mm`

## MODIFIED Requirements

### Requirement: [state.model] The game state has a fixed shape
The game state SHALL be an object with exactly three fields, in this order: `table`,
`{ width, depth }`, both greater than 0; `stands`, a list of `{ id, base, position: { x, y },
facing }`, with `base` as `state.bases` describes and `facing` in tenths of a degree, 0–3599
(0 north, 900 east); and `units`, a list of units (`state.unit-shape`). Numbers other than
positions are integers (`state.integers`). Text that breaks a rule fails to decode with
`invalid-shape` at the offending field's path.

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

### Requirement: [state.turn-point] Turning a point about a centre
Turning a point at offset (x, y) from a centre by Δ, positive clockwise, SHALL place it at
offset (x·cos Δ + y·sin Δ, −x·sin Δ + y·cos Δ), with sines and cosines from `state.trig`, and
the result is rounded per axis to 0.1 mm (`state.integers`), −0 stored as 0.

#### Scenario: [state.turn-point#quarter] A quarter turn clockwise
- **GIVEN** the point (0, 10) and the centre (0, 0)
- **WHEN** it is turned by 900
- **THEN** it is at (10, 0)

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

### Requirement: [state.relayout] Laying a regiment out again keeps slot 0
When a command re-lays a close-order unit after its stand order changes, slot 0's centre SHALL
stay where it was: the new first stand is placed at its block's centre from that point, rounded
per axis to 0.1 mm (`state.integers`), and the other stands are then laid out from the new first stand
(`state.slot-centre`).

#### Scenario: [state.relayout#anchor] The new front-left stand takes slot 0
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` and `S3` are swapped
- **THEN** `S3` is at (0, 0) and `S1` at (50, 0)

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
