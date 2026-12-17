# Design

## Context

Builds on `docs/architecture.md`, as it will be once `dice`, `box-select` and `table-mat` are
archived. This change's MODIFIED blocks are written against those specs and must be archived
after all three; its tickets start once their epics are done. What this change leans on:

- **Core** (`docs/architecture.md › Core`): Zod schemas with `superRefine` for cross-field
  rules, one module per command, `trig.ts` for deterministic turns, and `encodeJson` writing
  defaults (as `rolls` and `mat` do).
- **App edges and stores** (`docs/architecture.md › App`): measure mode pauses the stand tools
  through `enabled()` callbacks on the drag and stand-keys edges. Terrain mode reuses that
  hook. Picking is our own `Raycaster` against named objects.
- **`table-mat`**: `renderer/mat-textures.ts` and the table top's 300 mm UV tiling, which hills
  reuse so they blend into the table.

## Goals / Non-Goals

**Goals:**
- Terrain is plain data in `GameState`. Every look is derived from it, the same in every browser.
- The geometry that later rules need (footprints, outlines, ground height) lives in core, so
  line of sight and terrain setup can reuse it.
- Terrain stays cheap: a full 6 × 4 ft table of 30 pieces renders at 60 fps on a 2020 laptop
  with integrated graphics.

**Non-Goals:**
- Physics, terrain rules and line of sight.
- Level of detail and instancing across pieces (only within one piece).

## Decisions

### 1. Terrain in core (`terrain.piece`, `terrain.size`, `terrain.categories`, `terrain.catalog`, `terrain.default`)

- `core/src/model/terrain-kinds.ts`: `TERRAIN_KINDS`, a `const` record keyed by kind ID with
  `{ theme, type, category, size }`. `size` is the default area or path size, or the model
  footprint `{ width, depth }`. `TerrainKindSchema = z.enum(keys)`, and `CATEGORIES` lists the
  nine categories. Names live in the app (§5), as mat names do.
- `core/src/model/terrain.ts`: `AreaSizeSchema`, `PathSizeSchema`, `ModelSizeSchema` (a union on
  `type`) and `TerrainPieceSchema` (`z.strictObject`), with a `superRefine` that checks
  `size.type` against the kind (path `size.type`), height presence (`size.height`), and repeated
  points (`size.points.<i>`).
- `GameStateSchema` gains `terrain: z.array(TerrainPieceSchema).default([])` right after
  `table`. The existing `repeatedIds` refinement takes the terrain IDs too, so an ID is unique
  across stands, units and pieces. `newGame()` returns `terrain: []`.
- *Alternatives:* storing the category on each piece (rejected: it would be data that can
  disagree with the kind); absolute path points (rejected: moving and turning a path would
  rewrite every point and gather rounding drift; offsets at facing 0 work like a stand's base).

### 2. Outlines, footprints and the ground in core (`terrain.outline`, `terrain.footprint`, `terrain.on-table`, `ground.height`)

- `core/src/model/terrain-outline.ts`: `outlinePolygon(size)` returns the outline at facing 0 as
  float points: ovals with 360 vertices (one per degree, from `trig.ts`), rounded rectangles with
  90 vertices per corner, blobs as 8 points plus 3 Chaikin rounds (64 vertices). `chaikin(points,
  rounds, closed)` is shared with path centre lines. Only `+ − × ÷`, `Math.sqrt` and the trig
  table are used, so no determinism exception is needed.
- `core/src/model/terrain-footprint.ts`: `terrainFootprint(piece)` is either `{ kind: "polygon",
  points }` (areas, models) or `{ kind: "path", line, halfWidth }`, turned and placed.
  `containsPoint` and `distanceToEdge` work on either.
- `core/src/model/ground.ts`: `groundHeight(terrain, point)` follows `ground.height`, and
  `groundNormal(terrain, point)` uses central differences 0.5 mm apart. A per-piece cache keyed
  by object identity (pieces are immutable) keeps each hill's polygon and bounding box, so
  points outside the box cost one comparison.
- *Alternatives:* exact ellipse distance (rejected: iterative; 360 vertices are within 0.002 mm on
  the scenarios' hills); analytic smooth slopes (rejected: a flat top with a straight slope is
  how tabletop hills are built, and a stand on it reads clearly).

### 3. The five terrain commands (`terrain.add`, `.move`, `.rotate`, `.resize`, `.remove`)

- One module each in `commands/`, sharing `terrain-checks.ts` (`findPiece`, `checkTerrainList`,
  `onTable`). `CommandSchema` and the exhaustive switch in `apply-command.ts` gain them.
- `terrain.move` limits each axis separately: from the listed pieces' extreme x and y it
  computes the allowed range `[lo, hi]` of integer offsets that keep every position on the
  table, then clamps `by` into it. That is the "cut toward 0" of the spec, since the current
  positions are on the table and 0 is always in range.
- `terrain.resize` takes `AreaSizeSchema | z.strictObject({ type: z.literal("path"), width })`.
  For a path it copies the existing `points`.

### 4. Terrain mode, selection, drag and drawing as view state (`terrain-mode.*`, `terrain-select.*`, `terrain-drag.*`, `terrain-turn.*`, `path-draw.*`)

- `renderer/terrain-store.ts`: `{ mode: boolean; selection: EntityId[]; drawing: PathDraw |
  null }`, with `followGame` pruning pieces that leave the game, like `selection-store.ts`. The
  pure reducers are in `logic/`: `terrain-selection.ts` (click, Shift+click, clear, select
  all), `terrain-drag.ts` (offset from the grab point, clamped with the core's `terrain.move`
  range so the preview equals the command), and `path-draw.ts` (add a point with the 5 mm and
  100-point rules, remove the last one, finish to `{ position, points }` by the rounded mean).
- `logic/terrain-mode.ts`: `switchTerrainMode(stores, on)` clears the other selection and
  turns measure mode off. The measure store's `on` actions call it with `false`, as do "Add
  unit", `replaceGame` and "New game".
- Edges: `renderer/terrain-input-edge.ts` owns the left button in terrain mode (picking, drag,
  rotate handle, drawing clicks and double-click, cursor). `renderer/terrain-keys-edge.ts`
  handles T, Q/E, Delete/Backspace, Escape, Enter and Backspace while drawing, and Ctrl+A in
  terrain mode. The existing drag, stand-keys, box and select-all handlers get `enabled = () =>
  !measureOn() && !terrainOn()`, so they are switched off, not rewritten.
- The rotate handle reuses `rotate-controller.ts` with a target of either a stand or a piece:
  the angle maths of `rotate.drag` is shared.
- Picking: each piece has an invisible pick proxy `terrain-pick:<id>`, its footprint extruded to
  its drawn height (5 mm for flat pieces). The nearest hit along the ray whose point is on the
  table wins (`terrain-select.click`, `terrain.clip`). Stand meshes are skipped in terrain
  mode.
- *Alternative:* picking by ground point and drawing order (rejected: a click on a tall
  building's roof would pick what lies behind it).

### 5. Catalogue presentation, the gallery and the dialogs (`gallery.*`, `terrain-form.validation`, `terrain-edit.dialog`, `terrain-label.hover`)

- `app/src/logic/terrain-catalog.ts`: per kind its name, theme order, thumbnail URL and model
  recipe (§7); per category its name and placeholder colour. It is a `Record` keyed by the core
  kind type, so a missing kind is a type error.
- `app/src/logic/terrain-form.ts`: the pure form model shared by the gallery and "Edit terrain":
  parse one-decimal values in the chosen units, convert with `Math.round` (1 in = 25.4 mm),
  range checks with the spec's messages, defaults from the core kind, and `changed(before,
  after)` for "Save".
- `shell/terrain-gallery-dialog.tsx`: a shadcn `Dialog` with `Tabs` (vendor `tabs` into
  `components/ui/`), a tile grid, an area panel (`Select` for the outline, `Input`s) and a path
  panel. `shell/edit-terrain-dialog.tsx` reuses the panels. `toolbar.tsx` adds "Terrain"
  (`aria-pressed`), "Add terrain" and "Edit terrain" after "Range".
- `renderer/terrain-label.tsx` (`data-testid="terrain-label"`) and `renderer/draw-hint.tsx`
  (`data-testid="draw-hint"`) are DOM overlays projected like `unit-label.tsx`.

### 6. Drawing terrain (`terrain.render`, `terrain.drape`, `terrain.clip`, `terrain.looks`, `ground.stands`)

- `renderer/terrain/terrain-layer.tsx` renders one group `terrain:<id>` per piece, in
  `terrain` order, each subscribing to its own piece (like stands).
- **Hills:** a heightfield over the hill's bounding box on a 5 mm grid, vertex height from that
  hill's own profile, triangles whose three vertices are all at 0 dropped. The outline edge sits
  at height 0, so the grid's steps there are invisible. Overlapping hills draw the higher
  surface by depth testing, which is exactly the `max` of `ground.height`. The material is the
  table top's mat material with the same world-space UVs (x / 300, y / 300), so a hill blends
  into the mat, darkened by its normals under the scene lights.
- **Flat areas and paths:** the footprint is triangulated (`THREE.ShapeUtils`), edges longer
  than 10 mm are split, and each vertex is lifted to `groundHeight + 0.5 + 0.05 × index` mm,
  where `index` is the piece's place in `terrain`. That gives drawing order without z-fighting.
  Path ribbons are sampled every 5 mm along the centre line, with round end caps.
- **Scatter:** `logic/terrain-scatter.ts`: `scatter(piece)` returns `{ item, x, y, scale,
  turn }[]` from a mulberry32 PRNG seeded by the FNV-1a hash of the piece ID. Points come from
  rejection sampling inside the outline inset by 10 mm, counts follow `terrain.looks`, and
  fences place posts at fixed 40 mm steps. It is pure and unit-tested (`terrain.looks#seeded`).
  Items are drawn with one `InstancedMesh` per item model per piece, at `groundHeight` under each
  item.
- **Clipping:** `renderer.localClippingEnabled = true`. Every terrain material shares four
  `Plane`s at the table's edges, updated when the table changes. Pick proxies are clipped by
  the on-table check in §4.
- **Stands on the ground:** `stand-mesh.tsx` sets the stand group's position y to
  `groundHeight(centre)`. Its quaternion is the facing turn followed by the rotation taking
  +y to `groundNormal(centre)`. It subscribes to the terrain list through a selector of the
  hills only, so moving a house doesn't re-render stands.
- Overlays (selection and terrain outlines, the rotate handle, rulers, rings, ghosts and the
  move line) are drawn with `depthTest: false` and a high `renderOrder`, so a hill never hides
  them.

### 7. Models: CC0 packs, recipes and loading (`terrain.models`, `terrain.render#model-fit`)

- Sources (all CC0 1.0, checked on each pack's page and in its bundled licence):

  | Pack | Used for |
  |---|---|
  | KayKit Medieval Hexagon (github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) | house (`building_home_B`), cottage (`building_home_A`), chapel (`building_church`), watchtower (`building_tower_B`), wizard tower (`building_tower_A`), castle wall (`wall_straight`), gatehouse (`wall_straight_gate`), well (`building_well`) |
  | KayKit Space Base Bits (github.com/KayKit-Game-Assets/KayKit-Space-Base-Bits-1.0) | bunker (`basemodule_A`), landing pad (`landingpad_large`) |
  | Kenney Nature Kit (kenney.nl/assets/nature-kit) | bridges (`bridge_side_wood` + n × `bridge_center_wood`), standing stones (`stone_tallA`–`J`), temple columns (`statue_column`, `statue_columnDamaged`), giant mushrooms, trees, bushes, rocks, crops, fence parts |
  | Kenney Space Kit (kenney.nl/assets/space-kit) | crystals (`rock_crystalsLargeA`/`B`), pipeline parts (`pipe_straight`, `pipe_supportHigh`), comms dish (`satelliteDish_large`) |
  | Kenney Graveyard Kit (kenney.nl/assets/graveyard-kit) | ruined wall (`stone-wall-damaged`, with its `Textures/colormap.png`) |
  | Quaternius on poly.pizza (CC0 per model page) | barn ("Big Barn", `poly.pizza/m/vSqQNA7ez6`), barricade ("Barrier Single", `poly.pizza/m/wCUxgt2jSP`) |

- Only the files used are committed, under `packages/app/public/terrain/models/<pack>/`, with
  the two KayKit atlases. `public/terrain/LICENSE.md` lists every file's pack, URL and licence.
  Budget: 8 MB for all models, checked by a unit test, as is a licence line per file.
- A **recipe** per model kind (`logic/terrain-catalog.ts`) lists parts `{ file, offset, turn,
  scale }` or names a procedural builder: `ruined-temple` (a plinth and 8 columns, 2 damaged),
  `standing-stones` (7 menhirs in a ring), `comms-tower` (a lattice mast with the dish),
  `containers` (two ISO containers as boxes with ribs), and the bridge lengths (side + centre ×
  n + side). After assembly the group is scaled evenly so its plan bounding box fits the
  footprint and centred on it (`terrain.render#model-fit`).
- `renderer/terrain/model-cache.ts`: `createModelCache(load)`, like `mat-textures.ts`, keyed by
  kind, loading every part with `GLTFLoader` (`three/addons/loaders/GLTFLoader.js`). Failed
  loads stay failed (`terrain.models`). The placeholder is a box over the footprint, 30 mm tall,
  in the category colour from `colours.ts`. `App` takes an optional `terrainModels` loader;
  browser tests pass a fake that resolves a small box scene or rejects.
- **Thumbnails:** `packages/app/scripts/thumbnails.ts` (run by `yarn workspace @wargaming/app
  thumbnails`) opens the dev build at `?thumbnail=<kind>` in Playwright and saves a 128 × 128 PNG
  per kind to `public/terrain/thumbs/`. They are committed, and a unit test checks there is one
  per kind.
- *Alternatives:* assembling buildings from Kenney's modular Fantasy Town Kit (rejected: no
  complete houses, a lot of assembly per building); everything procedural (rejected: buildings
  would look like boxes); Draco compression (rejected for now: about 3 MB of models doesn't
  need a decoder worker).

### 8. Test bridge

`TestBridge` gains `getTerrainMode()`, `getTerrainSelection()`, `getPathDraw()` (the points so
far, or `null`) and `getGroundHeight(x, y)`.

### 9. Where scenarios are proved

| Scenarios | Layer |
|---|---|
| `terrain.piece`, `.size`, `.categories`, `.catalog`, `.outline`, `.footprint`, `.on-table`, `.add`, `.move`, `.rotate`, `.resize`, `.remove`, `.default`; `ground.height`; the modified `state.*` and `file.format` | core unit |
| `terrain.looks#seeded`, the form model behind `terrain-form.validation`, `path-draw` reducers, the catalogue covering every kind, thumbnails, models and licence lines | app logic unit |
| `ground.stands`, `terrain.drape`, `terrain.render`, `terrain.clip`, `terrain.models`, `terrain.looks#kinds` (named objects and bounds), every `terrain-mode`, `terrain-select`, `terrain-drag`, `terrain-turn`, `terrain-delete`, `terrain-label`, `gallery`, `path-draw`, `terrain-edit` scenario, and the modified `table-view` and `app-shell` scenarios | browser (fake model loader and textures) |
| One real round trip: add a hill and a house, draw a river, save, reload; the house's model loads | e2e (production build) |

## Risks / Trade-offs

- [Trees hide stands inside woods] → accepted for now (proposal, out of scope). A later change
  can hide trees near stands or lift them away, as players do with removable trees.
- [KayKit's textured atlas next to Kenney's flat colours] → buildings come from KayKit, scatter
  mostly from Kenney, and both are low-poly pastel. If it clashes, swap the scatter to KayKit's
  own trees and rocks in the recipes, with no spec change.
- [Measuring over hills is flat, while stands are drawn raised] → by design: the game state is
  flat. Overlays draw over hills (§6) so rulers stay readable.
- [Heightfield hills of 1,200 mm cost about 120,000 triangles] → the grid step can grow with
  size (5 mm up to 300 mm wide, then 10 mm) without changing the profile.
- [A large asset set in the repo] → about 3 MB of models and 0.5 MB of thumbnails, fetched per
  kind on first use.
- [Overlap with `box-select`] → `select.box`, `select.menu` and `select.all-keys` aren't modified
  here, because the gate only takes MODIFIED blocks of archived requirements. The terrain
  requirements state their precedence in terrain mode instead.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Click "Add terrain", add a hill, a wood and a house, and draw a river with a short bridge over
it. Drag a hill half off the table edge, turn pieces with Q/E and the handle, and resize the hill
with "Edit terrain". Turn terrain mode off, move a unit up the hill and watch it tilt. Undo,
save, reload and load the file back. `yarn start` serves the production build at
http://localhost:8080.

## What this adds to `docs/architecture.md`

- **Core:** `model/terrain-kinds.ts`, `model/terrain.ts`, `model/terrain-outline.ts`,
  `model/terrain-footprint.ts`, `model/ground.ts`, the five `terrain.*` commands and
  `terrain-checks.ts`, and `terrain` in `GameStateSchema`.
- **App:** `logic/terrain-catalog.ts`, `terrain-form.ts`, `terrain-scatter.ts`,
  `terrain-selection.ts`, `terrain-drag.ts`, `path-draw.ts`, `terrain-mode.ts`;
  `renderer/terrain-store.ts`, `terrain-input-edge.ts`, `terrain-keys-edge.ts`,
  `renderer/terrain/` (layer, hills, draped surfaces, scatter, model cache), `terrain-label.tsx`,
  `draw-hint.tsx`; `shell/terrain-gallery-dialog.tsx`, `edit-terrain-dialog.tsx`; stands on the
  ground; overlays drawn over terrain; the `terrainModels` prop on `App`; the vendored `tabs`.
- **Names:** `terrain:<id>`, `terrain-pick:<id>`, `terrain-selected:<id>`.
- **Assets:** `public/terrain/models/`, `public/terrain/thumbs/` and `public/terrain/LICENSE.md`.
