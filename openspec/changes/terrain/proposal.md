# Proposal

## Why

Wargames are fought over terrain: hills to hold, woods to hide in, rivers to cross, buildings to
garrison. The table has none, so no game can be set up as it would be on a real table. Every
system we plan to support needs a varied set of pieces, and Triumph! needs pieces that sit
against the table edge. Line of sight and terrain setup procedures (roadmap, Later) need terrain
in the game state with a footprint, a height and a rules category.

## What Changes

- **Terrain in the game state.** The state gains a `terrain` list. Each piece has an ID, a kind
  from the catalogue, a position and a facing, and its type's size: an **area** (hills, woods,
  fields, rough ground, rocky outcrops, ponds, mushroom groves) has an outline, a width and a
  depth, and hills a height; a **path** (rivers, roads, fences, hedges, walls, pipelines) has
  points and a width; a **model** (buildings, bridges, walls, props) has a fixed footprint.
- **A catalogue of 33 kinds in four themes:** Nature, Medieval, Fantasy and Futuristic. Each kind
  has a fixed rules category (hill, wood, field, rough, impassable, water, obstacle, building,
  road), which nothing enforces yet.
- **Commands** `terrain.add`, `terrain.move`, `terrain.rotate`, `terrain.resize` and
  `terrain.remove`, all undoable and saved with the game. Older saves load with no terrain.
- **Terrain mode.** A "Terrain" toolbar toggle, like "Ruler". While it is on, the player selects,
  drags, turns (handle, Q/E) and deletes terrain with the same gestures as stands, and stands
  can't be picked. While it is off, terrain can't be picked. Measure mode and terrain mode
  exclude each other.
- **The "Add terrain" gallery** lists the kinds by theme, with thumbnails. A model goes straight
  onto the table at the view's centre. An area asks for an outline (oval, rounded rectangle or
  one of three irregular outlines), a width, a depth and, for hills, a height. A path asks for a
  width, then the player clicks its points on the table. "Edit terrain" changes an area's or a
  path's size later.
- **Edge pieces.** Only a piece's centre must be on the table. Whatever hangs over an edge is
  cut off where the table ends, so half a hill can sit against an edge.
- **Hills shape the ground.** A hill has sloped sides and a flat top. A stand on a hill is drawn
  on the ground there, tilted to the slope. Overlapping hills take the higher ground, so a
  smaller, taller hill on a bigger one makes a two-step hill. Other pieces drape over hills.
  This is drawing only: positions, distances and moves stay flat.
- **Looks.** Areas and paths are generated in code (scattered trees, crop rows, rocks, water,
  banks, fence posts, hedges, stones), the same for every player from the piece's ID. Hills use
  the table's mat texture. Buildings and props are CC0 low-poly models.

## Out of scope

- Rules: blocking movement, impassable terrain, line of sight, cover. Terrain is scenery and
  data for now.
- Hiding or lifting trees when stands are inside a wood.
- Editing a path's points after drawing it, reordering pieces, and resizing models.
- Snapping pieces to edges or to each other.
- Terrain setup procedures, random terrain and terrain from game packs.
- Uploading your own models.

## Capabilities

### New Capabilities

- `terrain`: terrain pieces in the game state, the catalogue, the terrain commands, the ground
  height, and how pieces are drawn.
- `terrain-tools`: terrain mode, selecting, moving, turning and deleting pieces, the "Add
  terrain" gallery, drawing paths, "Edit terrain" and the hover label.

### Modified Capabilities

- `game-state`: `state.model` gains `terrain`, `state.command-model` adds the terrain commands,
  and the scenarios that spell out a state's JSON (`state.bases`, `state.remove-stands`)
  include it.
- `game-files`: the example file text (`file.format`) includes `"terrain":[]`.
- `table-view`: stands are drawn on the ground (`table.render`), and the stand gestures that
  pause in measure mode also pause in terrain mode (`drag.move`, `drag.cursor`, `select.click`,
  `select.toggle`, `rotate.handle`, `rotate.keys`). `select.box`, `select.menu` and
  `select.all-keys` belong to the unarchived `box-select`, so the gate won't take MODIFIED blocks
  for them yet; `terrain-mode.exclusive` and `terrain-select.all` state that they take
  precedence in terrain mode instead.
- `app-shell`: the toolbar gains "Terrain", "Add terrain" and "Edit terrain"
  (`shell.toolbar`), and "Delete" deletes terrain in terrain mode (`delete.selected`).

## Impact

- `packages/core`: `model/terrain.ts` (schemas, catalogue IDs, outlines, footprints),
  `model/ground.ts` (ground height and slope), five commands in `commands/`, and
  `GameStateSchema`.
- `packages/app`: a terrain catalogue in `logic/`, terrain mode, selection and drag in the edges
  and stores, piece renderers in `renderer/terrain/`, stands placed on the ground, the gallery,
  path drawing and edit dialogs, and the toolbar.
- Assets: CC0 GLB models and thumbnails under `packages/app/public/terrain/`, with a licence
  note.
- Builds on `table-mat` (hills use the mat), `dice` and `box-select`, and is archived after them.
- `docs/roadmap.md`: "Terrain, placed by hand" moves to Now, with themes from "More terrain".
