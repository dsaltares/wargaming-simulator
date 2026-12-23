# Proposal

## Why

A wargame has sides, but the app doesn't know them: every base is the same grey, and nothing says
whose unit is whose. Any game needs players, and Triumph! also needs to know each player's army,
because the terrain rolls and the deployment order depend on its ratings.

## What Changes

- **Every game has players,** each with a name and a colour. Both games start with two, "Player 1" in
  red and "Player 2" in blue. A Generic game can have 1 to 8, and a Triumph! game always has 2: the
  limits come from the game's pack.
- **Every unit belongs to one player.** Its bases take the player's colour, and the label shown when
  hovering adds the player's name. The front marker turns off-white, so it shows on every colour.
- **"Players…"** in the "Game" menu opens a dialog to add, remove, rename and recolour players, saved
  as one undo step. A player who still has units can't be removed.
- **Choosing the player.** "Add unit" gets a Player field that remembers the last choice, pasted units
  keep their player, and a "Player" submenu in the "Edit" menu gives the selected units to another
  player.
- **Factions.** In Triumph!, each player can pick one of the 656 army lists by searching for its name.
  The dialog shows its dates, invasion and maneuver ratings and home topography.
- **One general per army.** Making a stand the general makes the player's old general an ordinary
  stand.
- **Saved games still load.** Their units all belong to Player 1, and can be handed over from the
  "Edit" menu.

## Out of scope

- Turns, and who may move what: this is one shared screen, and anyone can move anything.
- Accounts, joining a game and online play.
- Owners for terrain, loose tokens, dice rolls or deployment zones.
- Teams of several players.
- Factions in Generic games.
- Building or checking an army: a faction doesn't limit which troops its player adds. Troop options,
  allies and battle cards stay out of this public repository.
- Filling in the terrain wizard from the factions, and choosing which rating applies when a list has
  several: `triumph-setup`.

## Capabilities

### New Capabilities

- `players`: a game's players, whose unit is whose, and the controls to change both.
- `triumph-factions`: the army lists, and choosing one for a player.

### Modified Capabilities

- `game-state`: the players in the state, a unit's player, and the new commands.
- `game-packs`: how many players a pack allows, whether they have factions, and Triumph!'s menus and
  "Add unit" dialog.
- `unit-tools`: the Player field, the hover label, and grouping within one player.
- `tokens`: the hover label.
- `clipboard`: whose a pasted unit is.
- `triumph-troops`: one general per player, and the preview's colour.
- `triumph-camps`: the preview's colour.
- `app-shell`: the new menu items.

## Impact

- `packages/core`: `players` in the state, two commands, and the army lists (111 kB, `army-lists.json`
  in this change, for review).
- `packages/app`: the "Players" dialog, the "Player" submenu, and the colours of the bases. One new
  library, `cmdk`, for the searchable list.
- Files, autosaves and clipboards from before this change load unchanged.
