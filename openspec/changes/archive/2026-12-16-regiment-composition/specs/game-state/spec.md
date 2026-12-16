## ADDED Requirements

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
- **THEN** they are at (-18, 19), (19, 19), (-37, -13), (0, -13) and (37, -13)

### Requirement: [state.stagger-place] Where a staggered layout goes
A staggered layout centred on a point C at facing f SHALL take each stand's offset from the
mean of the layout's centres, with the front row toward forward, turn it by f as
`state.turn-point` says but without rounding, add it to C, and round the result per axis with
`Math.round`, −0 stored as 0.

#### Scenario: [state.stagger-place#turned] A layout facing east
- **GIVEN** three round 25 mm stands, chain 25 mm, 1 file, facing 900, centred on (0, 0)
- **WHEN** they are laid out staggered
- **THEN** they are at (21, 0), (-11, 19) and (-11, -18), all facing 900: the front stand to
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
per axis with `Math.round`, and the other stands are then laid out from the new first stand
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

## MODIFIED Requirements

### Requirement: [state.unit-commands] The unit commands
The unit commands and their `args` SHALL be exactly: `unit.add` `{ unit, stands }`;
`units.move` `{ unitIds, by: { x, y } }`; `unit.rotate` `{ unitId, facing }`; `units.remove`
`{ unitIds }`; `unit.group` `{ unit }`; `unit.ungroup` `{ unitId, units }` (`units` a list of
`{ id, name }`); `unit.rename` `{ unitId, name }`; `unit.formation` `{ unitId, formation,
stagger? }`; and `unit.swap` `{ unitId, a, b }`. Units, stands and
formations are as `state.model` and `state.unit-shape` describe.

#### Scenario: [state.unit-commands#json] The unit commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}`
  - `{"type":"units.move","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}`
  - `{"type":"unit.rotate","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","facing":450}}`
  - `{"type":"units.remove","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"]}}`
  - `{"type":"unit.group","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Skinks","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"]}}}`
  - `{"type":"unit.ungroup","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","units":[{"id":"BBBBBBBBBBBBBBBBBBBBB","name":"Skinks 1"}]}}`
  - `{"type":"unit.rename","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","name":"Saurus"}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"close-order","files":4}}}`
  - `{"type":"unit.formation","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","formation":{"type":"skirmish","chain":25,"spread":229},"stagger":3}}`
  - `{"type":"unit.swap","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","a":"V1StGXR8_Z5jdHi6B-myT","b":"Uakgb_J5m9g-0JDMbcJqL"}}`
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
with `Math.round`, −0 stored as 0. P₀, slot 0's centre, is the centre of the stand in slot 0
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
- **THEN** `B` is at (18, -18) (25·cos 45° = 17.68 mm, rounded)

#### Scenario: [state.slot-centre#block-first] A block in slot 0
- **GIVEN** a close-order unit with 3 files of a 40 × 40 mm rect stand `M` at (10, -10) and
  20 × 20 mm rect stands `A` and `B`, in that order, facing 0
- **WHEN** the slot centres are computed
- **THEN** `A` is at (40, 0) and `B` at (40, -20) (P₀ is (0, 0))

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

### Requirement: [state.placement] A new block that lands on others moves aside
If a stand of a unit being placed (by `unit.group`, `unit.formation`, `unit.swap`, or the app
before `unit.add`) would be off the table or overlap another unit's stand, the whole unit SHALL
move, keeping its layout and facings, by the first free offset of a search on a 5 mm grid:
rings of growing Chebyshev distance (0, 5, 10 mm, …), each ring nearest first by straight-line
distance, ties to the lower y and then the lower x. If none is free, the command fails with
`no-room` and changes nothing.

#### Scenario: [state.placement#no-room] No room for the block
- **GIVEN** a 6 × 4 ft table holding only a stand `X` with a rect base 1829 mm wide and 1171 mm
  deep at (0, -24), and 25 × 25 mm rect stands `A` at (0, 585) and `B` at (100, 585), all
  facing 0 (a strip 48 mm deep is free along the north edge)
- **WHEN** `A` and `B` are grouped as a close-order unit with 1 file
- **THEN** it returns the error code `no-room` and nothing changes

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
- **THEN** `S1` to `S7` are at (-12, -7), (25, -7), (62, -7), (-30, -39), (7, -39), (44, -39)
  and (81, -39), all facing 0, and the unit is a skirmish unit

#### Scenario: [state.set-formation#stagger-close-order] Stagger needs skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** its formation is set to close order with 3 files and `stagger` 3
- **THEN** it returns the error code `invalid-formation` and nothing changes
