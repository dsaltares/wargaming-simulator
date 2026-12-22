# Proposal

## Why

Every Triumph! army has a camp. It takes up room on the table, blocks movement, can be attacked,
and is worth 8 points when sacked, but the app has no way to put one down. This small change
follows `triumph-troops`, so that `triumph-setup` only has to place camps.

## What Changes

- **"Add unit" offers camps in Triumph!**, after the troop types: Camp, Fortified Camp, and Pack
  Trains with camels or donkeys. The last three are the mod's versions for the battle cards.
- **A camp has a size.** Choosing one replaces "Stands" and "First stand is the general" with
  Width (4 to 16 MU) and Depth (1 to 4 MU), the rules' limits. It starts at 4 × 2 MU.
- **A camp is a one-stand unit.** It is selected, moved, snapped to, renamed, deleted, undone,
  copied and saved like any other, and no stand can overlap it.
- **Camps show the mod's art**, centred on the base and never stretched, under the same licence
  as the troop art.

A camp isn't terrain, because no stand may overlap it (rule 68.4). Nor is it a troop type: it
can't be the general.

**Garrisons need nothing new.** The player deletes the garrisoning stand. It can't move or shoot
for the rest of the game, and is lost with the camp. The app doesn't record which stand it was;
renaming the camp, for example to "Camp (Spear)", does.

Generic games are unchanged.

## Out of scope

- Checking where a camp is, or that each army has one: open terrain, the base edge, the centre
  third and the order of placing are `triumph-setup`'s.
- Storing or showing a garrison, and working out a camp's combat factor.
- Resizing a camp, or changing its kind, after adding it. Delete it and add another.
- Preventing a camp from being moved. Players have to place it.
- Shapes other than a rectangle, which the rules allow.
- What the battle cards do, and whether an army may have them.

## Capabilities

### New Capabilities

- `triumph-camps`: the kinds of camp, a stand's camp in the game state, adding one, and its art.

### Modified Capabilities

- `game-packs`: `pack.data` lists camps; `pack.add-unit` offers them.
- `game-state`: `state.model` allows a stand's optional `camp`.
- `triumph-troops`: `troop.art` no longer says that every stand without a troop has no art.

## Impact

- `packages/core`: the camp IDs and the stand's `camp` field. No new command.
- `packages/app`: the camp catalogue, the packs, the "Add unit" dialog, the stand's art, and four
  images in `public/triumph/camps/`.
- Files and autosaves from before this change load unchanged.
