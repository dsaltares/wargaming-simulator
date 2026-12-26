# Proposal

## Why

A Triumph! battle is won on points of troops lost, and the app loses track of them: once the deployment is
over, a deleted stand is simply gone. Players have to keep the fallen aside in their heads and add them up,
half points and the camp included. The app already knows what every stand is worth, so it can keep the count.

## What Changes

- **Delete means lost, once the deployment is over.** After "Finish" or "End setup", Delete moves the selected
  stands to their player's losses instead of removing them. During the deployment it still puts an imported
  army's stands back in reserve. A game that never had a guided deployment deletes as it does today.
- **A lost camp is a sacked one.** It counts 8 points, and its garrison is lost with it.
- **"Lost" in "Take off the table",** in the "Edit" menu, records a loss at any time and in any Triumph! game,
  for camps too. "Set aside" there is for a stand that leaves the battle without being lost, such as one that
  sacked a camp.
- **The "Armies" panel lists the losses** of each player, with their points out of 16. "Back to reserve" takes
  back a stand lost by mistake, and "Remove" a camp.
- **The panel says when a player meets the victory condition:** their enemy has lost at least 16 points, and
  they have lost fewer than their enemy.

## Out of scope

- Turns. The rules look at the losses at the end of a turn; the players know when that is.
- Ending or locking the game when someone wins, and any message outside the "Armies" panel.
- Resolving combat, or deciding by itself what is lost: a player always presses Delete.
- Setting aside the stand that sacks a camp by itself.
- Counting a flank march that never arrives, or bowmen set aside. The rules don't count them as lost.
- A reminder that a lost general makes moves cost more. The lost stand's row names the general.
- Victory conditions of other games, such as Grand Triumph!, and losses in Generic games.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `triumph-armies`: stands and camps that are lost, what "Delete" and "Take off the table" do with them, and the
  lost points and victory condition in the "Armies" panel.

## Impact

- `packages/core`: one more place for a stand off the table, one optional field of an army, and one more value
  of `army.take-off`'s `place`. No new command. Files from before this change load unchanged; files with losses
  don't load in earlier versions.
- `packages/app`: Delete, the "Take off the table" submenu and the "Armies" panel. No new libraries.
- Builds on `triumph-list-import`, which is built and archived.
