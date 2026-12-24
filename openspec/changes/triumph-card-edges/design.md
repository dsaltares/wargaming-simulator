# Design

## Context

Builds on `triumph-terrain-wizard` (decisions 1 to 3) and `triumph-setup` (the wizard is now "Set up
battle", and "Place terrain" starts the deployment), both archived. The deployment is unaffected. `PieceChoice` holds a `shape` that the
step "Pieces" and `pickPieces` fill in, and `layoutPieces` copies it into each `LayoutArea`. `layOut`
already places both shapes, and its tests cover edge pieces on every card.

## Goals / Non-Goals

**Goals:**
- One place that knows which locations are half discs, used by the drawing and by the layout.

**Non-Goals:**
- Changing how an Edge piece is sized, placed or drawn.

## Decisions

### 1. The shape comes from the location (`tgen.layout`)

- `terrain-cards.ts` already has `HALF_DISC_LOCATIONS`, 1 and 5, from which `locationRect` gives the SVG
  and the overlay their half discs. It gets one exported function that gives a location's shape from that
  same list: `edge` for a half disc, else `ordinary`. The layout uses it.
- `shape` goes from `PieceChoice`, along with `hasShape`, the `shape` action and the Shape list.
  `LayoutArea` loses it too, and `layOut` works it out for each piece.
- *Alternatives:* a flag on each of the 216 locations (rejected: it is the same on every card); deriving it
  from the sides (rejected: some full discs also touch only a table edge, such as location 4 of card 4);
  keeping the choice with Edge as its start, as paragraph 26.1b allows (offered, and not chosen).

### 2. An Edge piece stays a half oval on the edge

It stands for a whole feature that lies halfway out of the table, as in rulebook paragraphs 15.2 and 26.6.
*Alternative:* a full outline centred on the edge (rejected: half of it would float beside the table, and
the legal sizes are those of the half on it).

## Risks / Trade-offs

- **An ordinary village, or a deeper piece, can no longer be generated at 1 and 5.** → It can be edited by
  hand after "Place terrain".

## Sources

Triumph! rules 15.2, 17.2, 26.1b, 26.5, 26.6 and all 36 cards of Appendix H.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Create a Triumph! game with "Set up the battle" checked and roll through to "Pieces": no piece has a Shape.
Click "Pick for me", "Next" and "Draw a card": pieces 1 and 5 are half ovals on the table edge, where the
card has its half discs, also after "Turn the card".
