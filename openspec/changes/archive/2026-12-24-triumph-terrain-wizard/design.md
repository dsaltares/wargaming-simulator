# Design

## Context

Builds on `docs/architecture.md` (**Terrain in the app**, the dice store and tray, the deployment
layer) and on `triumph-terrain`, which is built: it brought the kinds, the legal sizes and
`edgePose`. What shapes this change:

- `dice.roll` already draws fairly, tumbles and logs, so the wizard needs no dice of its own.
- `table.paste` can add pieces but not remove any. Replacing terrain with it would take two commands.
- A layout has to be found by search: a card fixes the box and the sides, not the position.

## Goals / Non-Goals

**Goals:**
- The rules as pure functions over plain data, so each is tested without a dialog.
- `triumph-setup` can pass in ratings and topographies, and skip the typing.

**Non-Goals:**
- Finding every legal layout, or the best-looking one.

## Decisions

### 1. Everything but one command is app code in `triumph/` folders

| Module | Holds |
|---|---|
| `logic/triumph/terrain-cards.ts` | `TERRAIN_CARDS`, `turned(card)`, `cardNumber(a, b)`, `locationRect` |
| `logic/triumph/terrain-rules.ts` | the tables, scores, legal types and limits, `pickPieces(random)` |
| `logic/triumph/terrain-wizard.ts` | the steps as a reducer: state, action, what is allowed next |
| `logic/triumph/terrain-layout.ts` | `layOut(card, pieces, random)` |
| `shell/triumph/terrain-wizard-dialog.tsx`, `terrain-card-dialog.tsx`, `terrain-card-svg.tsx` | the dialogs and the drawing |
| `renderer/triumph/terrain-card-layer.tsx`, `terrain-card-store.ts` | the overlay, and the current card |

- `terrain.set` is general, so it goes with the other terrain commands in core.
- The wizard's state stays in the dialog, and is not in the game state: it is a way to make one
  command. *Alternative:* storing each step as commands, so that an opponent online sees the choices
  (rejected until there is online play; they do see the rolls).

### 2. Cards are data, and one drawing (`card.deck`, `card.art`)

- A card is six `{ box, sides }`, two stream ends and a coast side. `locationRect` gives a marker's
  place in table mm; the SVG and the overlay both use it, so they can't disagree.
- The SVG's `viewBox` is the table in mm. It uses the theme's CSS variables, so it follows light and
  dark. The style is ours: green markers, bars on the touched sides, arrows and a wave band. The
  rulebook's brown discs, "S" triangles, "C" bar and dice pictures aren't used.
- The positions and numbers are the published ones, as the user chose, so a card here matches the
  printed one. They were read from the vector drawings of Appendix H, and the count, the numbering and
  the images of all six pages were compared.
- *Alternatives:* images of the cards (rejected: they are the publisher's artwork); a deck of our own
  layouts (offered, and not chosen).

### 3. Laying out is random tries (`tgen.layout`)

1. Lay the coast, if any.
2. For each piece in order, pick a facing and a position that touch the given sides, sliding at random
   along a side that isn't fixed. Take the first of 30 that overlaps nothing laid so far.
3. For a stream, search a 10 mm grid over its two boxes for a way round the pieces, widened by half
   the stream. Thin the route to at most 100 points, and check the smoothed footprint against the
   pieces, since smoothing cuts corners.
4. If any step fails, start over, up to 500 times, each area drawing a Width and Depth from its
   minimum up to its last ones. Then the step reads "Couldn't lay out this card. Try
   again." and "Place terrain" is disabled.

- A simulation of this with six pieces (three large), with and without edge pieces, a coast or a
  stream, laid out all 36 cards: usually at the first try, and in 7 at most. It left out step 3's
  thinning and smoothing, so the ticket for the stream must check that the test over every card still
  passes.
- Touching sides uses the outline's real extent, since irregular outlines don't fill their Width ×
  Depth.
- Streams avoid woods and marshes too, though the rules let them overlap.
- Sizes are drawn at random within the legal ranges, redrawn until wide enough across, and shrink
  after each failed try. At the starting sizes card 33 can't take a stream: its Large pieces 2 and 3
  share the stream's box SE, at least 160 mm across each, and always meet across it. At the minimum,
  6 MU, it lays out every time. Players can resize a piece afterwards.
- *Alternatives:* an exact packing solver (rejected: tries are enough, and variety is wanted); the
  starting sizes (rejected: card 33); always the minimum (rejected: every layout alike).

### 4. Rolls (`tgen.topography`, `card.draw`)

- Each roll is a `dice.roll` through the dice store, with `drawRoll` and `cryptoRandom`. The dialog
  shows the faces at once and doesn't wait for the tumble.
- Undo is off while a dialog is open, so a roll can't be taken back within the wizard. Reopening the
  wizard to roll again is possible, and visible in the log.

### 5. Order of work

`terrain.set`, the cards and the rules are independent. The SVG, overlay and card dialog need the cards;
the layout needs the cards; the wizard dialog needs them all.

## Risks / Trade-offs

- **The deck's positions come from the published game.** Drawing them ourselves avoids copying the
  artwork, but not any right the publisher may have in the set of 36 layouts. → The repository is
  public, so ask Washington Grand Company, as for the Triumph! art. The cards are one data file, easy
  to replace or remove.
- **Both players share one screen.** → The steps name the player who decides, and nothing is hidden,
  as at a real table.
- **Players may have other factions (`players-factions`) than the ones they typed ratings for.** →
  `triumph-setup` replaces the typing.

## Sources

Triumph! rules 4.3 (terrain boxes), 15 (sizes), 17 and Appendix H (cards), 20 to 26 (the procedure,
Tables 3 and 4). Ratings of 0 to 4 cover all 656 published army lists.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". Choose Game › Table › Generate terrain….
Choose "Arable" for Player A and "Dry" for Player B, and roll through the steps. On "Pieces" click "Pick
for me", on "Card" click "Draw a card" and "Lay out again" until you like it, then "Place terrain". Undo
takes it all away in one step. Game › Table › Terrain card… shows the same card, and "Show on the table"
draws it under the pieces.
