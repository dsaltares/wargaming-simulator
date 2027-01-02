# Proposal

## Why

Setting up a Triumph! battle is something two players do together, but online the wizard is a dialog on one player's
screen: the other sees neither the roll-off nor the terrain being chosen. A dialog that opened on both screens would be a
pop-up nobody asked for. So the setup becomes a stage of the game, with a place of its own before and at the table.

## What Changes

- **A room before the table.** The page of a new online Triumph! game is where each player picks a faction or imports a
  list, and clicks "Ready". Until both are ready, each sees only that the other is choosing or ready.
- **Both ready: the armies are revealed** and put into the game, and the table opens with the setup at its first roll. The
  first player to join is the far player, under their username. An army can still be changed until that roll.
- **The "Set up battle" dialog becomes a panel on the table**, at the top left, where the "Deployment" card then follows. It is
  part of the game: both players see every roll and choice, it survives a reload, and undo steps back through it. Solo play
  uses the same panel.
- **The terrain shows on the table while it is being laid out**, before "Place terrain".
- **Each step has a player.** At a shared table only they get its controls. The other reads "Waiting for Bo", with "Act for Bo"
  for when Bo is away or asks for it. Either player can roll.
- **"Hide"** folds the panel, and the "Deployment" card, into a small label, on one's own screen only.
- **Someone leaves during the setup:** the game goes back to the room, and whoever stays keeps their army. Later, whoever
  joins takes over the army on the table.
- **BREAKING:** the wizard's "Cancel" is gone. "End setup" ends the setup for everyone, and can be undone.

Online games created before this change have no room and go on as they are. Their tables get the panel, without a player
for each step.

## Out of scope

- A room or a setup panel for other games. Generic opens its table at once, as today.
- Enforcing who acts: the server still lets any player change anything.
- Checking troops against the army list's rules, and hiding anything once both are ready.
- Each player rolling their own die, swapping table edges, and telling a player who is away that it is their turn.
- Turn tracking after the deployment (`turns`).

## Capabilities

### New Capabilities

- `setup-room`: the page where the players of an online game choose their armies before the table opens.
- `triumph-setup-panel`: the setup of a Triumph! battle as part of the game state, and the panel that shows it.

### Modified Capabilities

- `triumph-terrain-wizard`: the wizard is the panel; its choices and rolls are steps of the game's history.
- `triumph-armies`: importing in the wizard moves to `triumph-setup-panel`.
- `triumph-setup`: the deployment remembers the two armies, for starting the setup again, and can't change during a setup.
- `shared-table`: when a table opens, how it starts, and the setup's rolls.
- `game-lobby`: "Open table" on the page of a game in its room.
- `game-results`: a game finished in its room has no table.
- `game-packs`: "Set up the battle" in the "New game" dialog starts the panel.
- `game-state`: the new field and commands.
- `pages`: the privacy page names the chosen army.

## Impact

- `packages/core`: the setup's schema and three commands, and the shape of an army chosen in the room.
- `packages/server`: a migration, the room, and starting a table from it.
- `packages/app`: the game's page, and the wizard as a panel over the game state.
- No new dependency.
