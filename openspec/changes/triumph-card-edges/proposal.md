# Proposal

## Why

The step "Pieces" of the battle setup asks whether pieces 1 and 5 are "Ordinary" or "Edge". At the table
nobody chooses that: the terrain card shows it, with a half disc on the table edge for an edge piece and
a full disc for an ordinary one. The card is only drawn in the next step, so the question comes too early
and shouldn't be asked at all.

## What Changes

- **No Shape in "Pieces".** The player chooses what each numbered piece is and how many are large, the
  large ones first. No piece is edge or ordinary yet. "Pick for me" no longer picks a Shape.
- **The card decides.** A piece whose location is a half disc is laid out as an Edge piece, and any other
  as an Ordinary one. On all 36 cards the half discs are locations 1 and 5.
- **Edge pieces come halfway out of the table edge.** As now, they are half ovals with the flat side on
  the edge: the half that is on the table. The half beyond it isn't drawn.

This is stricter than the rulebook, whose paragraph 26.1b lets the player choose an ordinary piece for
positions 1 and 5. The user chose to follow the card instead.

## Out of scope

- The Shape field of "Add terrain" and "Edit terrain", where a piece can still be changed by hand.
- The cards, their drawing, and the legal sizes.
- Drawing any part of a piece outside the table.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `triumph-terrain-wizard`: the step "Pieces" and "Pick for me" lose the Shape, and the layout takes it
  from the card.

## Impact

- `packages/app`: the wizard's rules, its step "Pieces" and the layout. Nothing in `packages/core`, no
  new libraries, and saved games are unaffected.
