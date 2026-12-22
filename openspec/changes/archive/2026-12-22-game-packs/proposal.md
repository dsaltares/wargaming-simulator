# Proposal

## Why

Every game gets the same tools today, whichever rules the players use. A Triumph! player sees
formations, files and Scatter dice that their game doesn't have, measures in inches instead of
MU, and has to set up the board by hand. A game should know which rules it is played with and
offer what those rules need. This is the roadmap's **Game packs** item, and the first of five
changes that make Triumph! playable.

## What Changes

- **A game has a pack.** There are two: Generic and Triumph!. A pack is data, checked by a
  schema: its units, table, maps, dice, terrain kinds, bases and whether it has formations.
- **"New game" asks which game to play.** It opens a dialog with a Game list, starting on the
  current game's. The choice is saved with the game and can't be changed afterwards.
- **Generic is today's app.** Its new game, tools and files are unchanged, apart from the new
  map below. Every existing game file and autosave loads as Generic.
- **A new Triumph! game** starts with an empty 960 × 640 mm table with both sides' deployment
  zones drawn.
- **Triumph! measures in MU** (1 MU = 20 mm, for 40 mm bases) everywhere: ruler, ring, moves,
  wheels, table and terrain sizes. The Units menu is hidden.
- **Triumph! units are single stands.** "Add unit" asks for a name and one of the game's four
  base sizes. Group, Ungroup, Reform and casualties are hidden, X does nothing, and Alt no
  longer picks single stands.
- **Only what fits is offered.** Triumph! has D6s only, its own table size and maps, and the
  six existing terrain kinds that its rules use.
- **A new Triumph! map, "Deployment zones":** 8 MU deep per side, with the terrain box lines,
  which also mark the centre third.
- **The clipboard stays within a game system.** What was copied in one can't be pasted in
  the other.

## The five changes

| Change | Delivers | Needs |
|---|---|---|
| `game-packs` (this one) | Packs, choosing a game, MU, hiding what doesn't apply | – |
| `triumph-troops` | The 26 troop types, their bases and textures, generals | `game-packs` |
| `players-and-factions` | Two players, each with a colour and a faction; units belong to a player | `game-packs` |
| `triumph-terrain` | Triumph!'s missing terrain types, small and large sizes, edge pieces | `game-packs` |
| `triumph-setup` | The setup wizard: roll-offs, topography, terrain cards, camps, deployment order | `players-and-factions`, `triumph-terrain` |

## Out of scope

- Everything the other four changes deliver. Until `triumph-troops`, a Triumph! unit has a
  base but no troop type; until `triumph-terrain`, its terrain keeps the Generic default sizes.
- 60 mm and 80 mm wide bases, and Grand Triumph.
- Enforcing rules: zones don't restrict where stands go, and the core applies any command
  in any game.
- Loading packs at runtime, private content packs, and other game systems.
- The Tokens panel, which stays the same in both games.

## Capabilities

### New Capabilities

- `game-packs`: the packs and their data, the game's pack in the game state, the "New game"
  dialog, a new Triumph! game, and what each pack offers or hides.

### Modified Capabilities

- `game-state`: `state.model` allows the optional `game` field; `state.initial` describes a
  new Generic game.
- `game-files`: `file.new-game` and `file.unsaved` go through the "New game" dialog.
- `measuring`: `measure.format` adds MU.
- `table-setup`: `deploy.catalog` adds "Deployment zones", with its geometry, and
  `deploy.lines-geometry` allows a map with both zones and lines.
- `clipboard`: `clip.storage` records which game the copies come from.

## Impact

- `packages/core`: the pack IDs, the optional `game` field, and `createNewGame` for either game.
- `packages/app`: the pack schema and data, the "New game" dialog, a units store that follows
  the game, and the menus, dialogs, dice panel, gallery, keys and picking that read the pack.
- `docs/roadmap.md`: the Triumph! changes become the **Now** section.
