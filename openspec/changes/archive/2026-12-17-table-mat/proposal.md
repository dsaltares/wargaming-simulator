# Proposal

## Why

The table is a flat green board. Real wargames tables use printed mats: grass, dirt, desert,
snow, ash wastes. The mat sets the scene for every game system we plan to support, and it is
the base the terrain change (`terrain`, next) is laid on. A mat is part of the game, not a
viewing preference, so both players see the same table and a saved game keeps it.

## What Changes

- **Seven mats**, each a tileable CC0 texture: Grass (the default, in place of the flat green),
  Grass and dirt, Forest floor, Wasteland, Desert, Snow and Volcanic.
- **A "Table" menu** in the toolbar, between "Game" and "Select", lists the mats with the current one
  marked. Choosing another one changes the mat.
- **The mat is game state.** The table gains a `mat` field, and a new `table.set-mat` command
  changes it. So changing the mat is undoable, saved in game files and autosaved, like any
  other change.
- **Older saves still load.** A game state, file or autosave without `mat` loads with Grass.
- The table top shows the mat's texture, repeated every 300 mm. Until the texture has loaded,
  or if it fails to load, the top shows the mat's base colour.

## Out of scope

- Terrain pieces: the `terrain` change.
- Table size presets and deployment aids (the roadmap's "Table setup").
- Uploading your own mat image, and mats from game packs.
- Mats that change across the table (painted roads, blended zones).
- Theme-dependent mats: a mat looks the same in the light and dark themes.

## Capabilities

### New Capabilities

- `table-mat`: the mat catalogue, the Table menu and how the mat is drawn.

### Modified Capabilities

- `game-state`: the table has a `mat` (`state.model`, `state.initial`), a new command
  `table.set-mat` (`state.command-model`), and the scenarios that spell out a game state's JSON
  (`state.bases`, `state.remove-stands`) include the mat.
- `game-files`: the example file text (`file.format`) includes the mat.
- `app-shell`: the toolbar gains the "Table" menu after "Game" (`shell.toolbar`).

## Impact

- `packages/core`: `model/game-state.ts` (the table's `mat`, defaulting to Grass on decode), a
  new `model/mat.ts` and `commands/table-set-mat.ts`, `apply-command.ts`.
- `packages/app`: `renderer/table-mesh.tsx` (textured top), a new `shell/table-menu.tsx`, the
  toolbar, and seven textures under `public/mats/` with their licence note.
- Existing tests that spell out the state JSON or the toolbar's button order.
- `docs/roadmap.md`: "Table mat" joins Now.
- Builds on `dice` and `box-select` (see design, Context), so it is archived after both.
