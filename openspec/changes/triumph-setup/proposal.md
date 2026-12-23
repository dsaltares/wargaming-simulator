# Proposal

## Why

Players and factions, camps, troops and the terrain wizard each work alone. Setting up a Triumph!
game still means copying ratings from the "Players" dialog into the wizard, remembering who won the
tactical advantage, and knowing the rulebook's deployment order by heart. This change joins them: from
two factions to two armies ready for the first turn.

## What Changes

- **"Set up battle…" replaces "Generate terrain…"** in the "Table" menu. It is the same wizard, with
  the players' names in place of "Player A" and "Player B".
- **The factions fill in the ratings.** The first step has each player's faction. A list with one
  rating or home sets it. A list with several, such as "4 (Under Alexander 335-328 BC)", asks which
  applies. A player without a faction types them, as before.
- **A new Triumph! game offers the setup.** "New game" gets the checkbox "Set up the battle", checked,
  which opens the wizard after "Create".
- **A "Deployment" card guides the rest.** After "Place terrain" it says whose turn it is to place what,
  in the rulebook's order: the disadvantaged player's camp, the advantaged player's camp, the
  disadvantaged player's centre troops, all the advantaged player's troops, the disadvantaged player's
  remaining troops, and then who takes the first turn. It is a guide only: it checks nothing and blocks
  nothing.
- **Pack trains.** At a camp step, "Pack train: place it later" moves that camp to after all troops.
- **Flank marches.** The card tells a player who may make one what they may hold back. Those troops are
  added on the player's first turn.
- **New units land in the right place.** During deployment, "Add unit" starts on the player whose step
  it is. Troops land in their player's zone and camps on their edge, facing the enemy.
- **Progress is saved with the game,** so it survives a reload, and undo steps back through it.
- **The dice tray moves to the west of the table, in every game.** There it is as far from one player as
  from the other, and clear of the panels on the right.

The first player has the far edge (the red zone) and the second the near one (the blue zone).

## Out of scope

- Checking placements, or counting points. The card names the rulebook's 24 and 16 points, and the
  players count them.
- A reserve for troops off the table. It belongs with list import, where a whole army waits to be placed.
- Turning the camera to each player: on one shared screen it stays where it is. In online play each
  player will see the table from their own side.
- Choosing or swapping table edges.
- Placing the flank march, turns, and command points.
- Battle cards other than the order of a pack train's camp.
- Tables other than 960 × 640 mm, such as Grand Triumph!.

## Capabilities

### New Capabilities

- `triumph-setup`: the deployment order, its progress in the game state, the "Deployment" card, and
  where units added during deployment go.

### Modified Capabilities

- `triumph-terrain-wizard`: factions fill in the first step, players have their own names, and placing
  the terrain starts the deployment.
- `game-packs`: the "New game" checkbox and the "Table" menu.
- `game-state`: the deployment's progress and its command.
- `players`: whom "Add unit" starts on during deployment.
- `triumph-troops`, `triumph-camps`: where new ones go during deployment.
- `dice`, `camera`, `table-setup`, `loose-tokens`: the tray's new place, and how far the view pans.

## Impact

- `packages/core`: one optional state field and one command. Files from before this change load unchanged.
- `packages/app`: the wizard's first step, a card over the 3D view, and the dice tray. No new libraries.
- Builds on `triumph-terrain-wizard`, which must be built and archived first.
