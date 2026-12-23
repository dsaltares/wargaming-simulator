# Proposal

## Why

Setting up a Triumph! table is a procedure of its own: dice decide whose homeland the battle is in,
who has the tactical advantage and how much terrain there is; a table says which types are allowed;
and a card says where each piece goes. By hand it takes a rulebook, a deck of cards and a tape
measure. `triumph-terrain` brings the pieces. This change does the procedure.

## What Changes

- **"Generate terrain…"** in the "Table" menu of a Triumph! game opens a wizard with five steps:
  1. **Topography.** Type each army's invasion rating, maneuver rating and home topography, and roll.
     The invaded player's homeland is the battlefield.
  2. **Tactical advantage.** Roll. The wizard names the player with the advantage, their score, and
     who may make a flank march.
  3. **Terrain score.** Roll, change the result by up to the advantage score, and see how many pieces
     that gives and whether a coast is allowed.
  4. **Pieces.** Choose a type for each piece, how many are large, and a stream or a coast. Only legal
     choices are offered. "Pick for me" fills in a random legal set.
  5. **Card.** Draw a terrain card, turn it to choose the base edge, and see the pieces laid out on
     it. "Lay out again" tries another arrangement, and "Place terrain" puts it on the table.
- **All dice are real rolls.** They tumble on the table and stay in the dice log, where both players
  can see them.
- **Terrain cards.** The 36 cards have the rulebook's numbers and positions, drawn in our own style as
  SVG. No artwork or text from the originals is used.
- **"Terrain card…"** shows a card without the wizard, draws one at random, and can show its boxes and
  markers on the table for placing pieces by hand.
- **One undo step.** "Place terrain" replaces the table's terrain in one command. The pieces are
  ordinary ones and can then be moved, turned and edited.

## Out of scope

- The players' factions (`players-factions`). The ratings and topography are typed; `triumph-setup`
  will fill them in from the chosen army lists, and say which player is A and which is B.
- Placing camps and troops, and doing anything with a flank march beyond saying who may make one.
- Roads and stream crossings, which the rules make optional: add a "Road", "Small bridge" or "Ford" by
  hand.
- Tables other than 960 × 640 mm, such as Grand Triumph!.
- Checking the terrain after it is placed or moved by hand.
- Saving an unfinished wizard, or the shown card, across a reload.

## Capabilities

### New Capabilities

- `triumph-terrain-wizard`: the terrain cards, the dice and rules of terrain generation, laying out a
  card, and the two dialogs.

### Modified Capabilities

- `terrain`: a command that replaces the whole terrain.
- `game-packs`: Triumph!'s "Table" menu.

## Impact

- `packages/core`: the `terrain.set` command.
- `packages/app`: new modules in the `triumph/` folders, two dialogs and an overlay on the table. No
  new image files or libraries.
- Builds on `triumph-terrain`, which is built.
