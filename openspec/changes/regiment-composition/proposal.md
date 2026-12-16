# Proposal

## Why

Real regiments are not uniform blocks: The Old World puts a champion or a character in the
front rank, and a monster or a chariot on a larger base among the rank and file. Today a
close-order unit can't be rearranged and holds only one base, so these units can't be set up.
Trying `units-and-formations` also showed two rough edges in skirmish: breaking a regiment into
skirmish leaves it in a tight block, and every new skirmish unit is laid out in rows of 3 and 4
whatever the models look like.

## What Changes

- **Swap stands in a regiment.** Alt+dragging a stand of a close-order unit onto another stand
  of the same unit swaps their places in the block (a new `unit.swap` command).
- **Mixed bases in close order.** The slot size comes from the most common base. A base that is
  a whole number of slots wide and deep takes a block of slots; a smaller one sits centred in
  one slot. Stands take blocks in unit order, each in the first free block that fits, front rank
  first. A base that fits neither way can't go in close order.
- Casualties in a mixed regiment are refilled from the rear by single-slot stands; bigger
  stands never move to fill a gap. With one base this is exactly today's rule.
- **BREAKING** (codes) `mixed-bases` is replaced by `base-misfit`: different bases are now
  allowed, and only a base that doesn't fit the slots is refused.
- **Staggered rows with chosen files.** A skirmish layout has rows of F and F + 1 stands in
  turn. The "Add unit" dialog asks for Files in skirmish too (default 3: today's 3/4 rows).
- **Close order to skirmish re-lays the unit** in staggered rows around its centre and facing,
  with Files defaulting to the regiment's files. `unit.formation` gains an optional `stagger`
  argument. Changing a skirmish unit's chain or spread still moves nothing.
- The roadmap moves "Units and formations" to Done and "Regiment composition" to Now.

## Out of scope

- Regiment moves (advance, pivot, wheel, reform with distances) and front-aligned or
  game-specific ranking rules (e.g. characters must be in the front rank).
- Dragging a stand into an empty slot, or reordering by anything but a swap.
- Choosing the slot size by hand; it always comes from the most common base.
- Re-laying a skirmish unit that is already skirmish, and staggered layouts for Group.
- Undo, save and load.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: close order with mixed bases (slot size, slot spans, packing, centre, refill),
  the `unit.swap` command, the staggered layout and `unit.formation`'s `stagger`, and the
  `base-misfit` code.
- `unit-tools`: Files for skirmish in "Add unit" and in the Formation dialog, re-laying on the
  way to skirmish, the Files range for mixed bases, and when close order is offered.
- `table-view`: Alt+drag of a regiment's stand swaps it with the stand it is dropped on.

## Impact

- `packages/core`: `model/formation.ts` (slot size, spans, packing, refill, staggered layout),
  `commands/unit-formation.ts`, a new `commands/unit-swap.ts`, `unit-checks.ts`,
  `apply-command.ts` and the `GameStateSchema` close-order check.
- `packages/app`: `logic/unit-form.ts` (Files for skirmish, the Files range, mixed bases),
  `logic/drag.ts` and `drag-input-edge.ts` (the swap drag), `stand-mesh.tsx` (the swap-target
  outline), `add-unit-dialog.tsx`, `formation-dialog.tsx` and `unit-form-fields.tsx`.
- Tests citing `mixed-bases` codes, `state.set-formation#to-skirmish`-style expectations in the
  Formation dialog, and `drag.alt#close-order` change with their scenarios.
- `docs/roadmap.md`.
