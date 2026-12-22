# Proposal

## Why

A Triumph! stand is of one of 26 troop types, which decides its base and how it moves and
fights, but the app only knows "a 40 × 15 mm stand". Players can't tell Spear from Pike on the
table, and have to know each type's base depth by heart. This is the second of the five changes
that make Triumph! playable, and follows `game-packs`.

## What Changes

- **A stand can have a troop type** and can be the general. Both are saved with the game,
  undone, copied and pasted like the rest of the stand.
- **"Add unit" asks for a troop type in Triumph!**, in place of a name and a base. The type gives
  the unit its name and its base.
- **Several stands at once.** "Stands" adds up to 24 one-stand units of the type, side by side,
  all selected, as one step of the history. The first can be the general.
- **"General" in the "Edit unit" menu** makes a stand the general, or stops it being one.
- **Stands show their type's art:** the flats from the Triumph! mod for Tabletop Simulator, with
  its yellow-bordered version for the general. The dialog previews it.
- **The art's licence and credits** ship next to it.

Generic games are unchanged.

## Out of scope

- Army colours. Every stand keeps today's grey until `players-and-factions` gives each player a
  colour; the art is transparent, so the colour will show through it.
- Enforcing one general per army, for the same reason: there are no armies yet.
- Changing a stand's type after adding it. Delete it and add another.
- The art's battle card variants (camels, plaustrella, mobile infantry, bow support and others)
  and camps. `triumph-setup` brings camps.
- Using the types' movement and combat factors. The art prints them; the app doesn't read them.
- 60 mm and 80 mm wide bases, and 3D figures.

## Capabilities

### New Capabilities

- `triumph-troops`: the troop types, a stand's troop in the game state, making a stand the
  general, adding troops, and their art.

### Modified Capabilities

- `game-packs`: `pack.data` lists troop types; `pack.add-unit` asks for a troop type and a count;
  `pack.hidden` lets "Edit unit" hold "General".
- `game-state`: `state.model` allows a stand's optional `troop`; `state.command-model` names the
  new command.

## Impact

- `packages/core`: the troop type IDs, the stand's `troop` field and the `stand.set-general`
  command.
- `packages/app`: the troop catalogue, the packs, the "Add unit" dialog, the "Edit unit" menu,
  the stand's mesh, and 52 images in `public/triumph/`.
- Files and autosaves from before this change load unchanged. Triumph! stands already in them
  have no type and look as they do today.
