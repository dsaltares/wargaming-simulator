# Design

## Context

Builds on `docs/architecture.md`, mainly **Core › State and commands**, **App › Shell** and
**Mapping and names**. What this change touches:

- `GameStateSchema.table` is `SizeSchema` (`{ width, depth }`). `encodeJson` encodes through
  `schema.parse`, so key order and defaults come from the schema.
- `renderer/table-mesh.tsx` draws the table as one box with a single `meshStandardMaterial` in
  `TABLE_COLOUR`. The scene has an ambient light and one directional light.
- The app has no static assets yet: there is no `packages/app/public/`.
- `theme-menu.tsx` already uses the vendored shadcn `DropdownMenuRadioGroup`.
- **It builds on `dice` and `box-select`,** which are approved but not yet archived. Their
  deltas modify the same requirements (`state.model`, `state.command-model`,
  `state.remove-stands`, `file.format`, `shell.toolbar`), and a MODIFIED block replaces the
  whole requirement. So this change's blocks are written against the specs as they will be
  once both are archived: the state has `rolls` (defaulting to empty on decode, as `mat`
  defaults to Grass), and the toolbar has "Select" and "Dice". This change is archived after
  both. Its tickets start once their epics are done, since they edit the same toolbar, schema
  and tests.

## Goals / Non-Goals

**Goals:**
- The mat is plain game data (an ID), so files, autosave, undo and later online play carry it
  for free.
- The download cost stays small: only the current mat's texture is fetched, and it is cached for
  the page's life.
- Browser tests never wait on the network for textures.

**Non-Goals:**
- Normal, roughness or displacement maps. A real mat is printed cloth, so a colour map alone
  looks right and keeps each mat under 1 MB.
- Breaking up visible tiling with a second, larger-scale texture sample. Revisit if the
  repetition shows at 300 mm.

## Decisions

### 1. The mat is an ID in core; names, colours and files are in the app (`state.model`, `state.set-mat`, `state.mat-default`)

- `core/src/model/mat.ts`: `MAT_IDS = ["grass", "grass-dirt", "forest-floor", "wasteland",
  "desert", "snow", "volcanic"] as const`, `MatSchema = z.enum(MAT_IDS)`, `type Mat`.
- `TableSchema` becomes `z.strictObject({ width, depth, mat: MatSchema.default("grass") })`. The
  default makes older states decode with Grass, and since `encodeJson` parses before writing,
  every encoded state carries `mat`. `newGame()` sets `mat: "grass"` explicitly.
- `core/src/commands/table-set-mat.ts` (`TableSetMatArgsSchema = z.strictObject({ mat:
  MatSchema })`, `apply` returns `{ ...state, table: { ...state.table, mat } }`), added to
  `CommandSchema` and the exhaustive switch in `apply-command.ts`. Setting the current mat
  succeeds. The menu avoids it (§3), so the history never gains a no-op step.
- `app/src/logic/mats.ts`: `MATS: Record<Mat, { name, colour, texture }>` plus `MAT_ORDER`
  (equal to `MAT_IDS`), the single source for the menu, the fallback colour and the texture
  URL. A `Record` keyed by `Mat` makes a missing mat a type error.
- *Alternatives:* bump the file `version` to 2 and migrate version 1 files (rejected: one
  defaulted field doesn't need a migration step, and `file.load-errors#version` would have to
  change); keep the mat in `localStorage` like the theme (rejected by the player: the mat is
  part of the game).

### 2. Seven CC0 colour maps, committed under `public/mats/` (`mat.catalog`, `mat.render`)

| Mat | ambientCG asset | Base colour |
|---|---|---|
| `grass` | Grass004 | `#606d30` |
| `grass-dirt` | Ground037 | `#989358` |
| `forest-floor` | Ground023 | `#675a4b` |
| `wasteland` | Ground106 | `#766248` |
| `desert` | Ground097 | `#c2a177` |
| `snow` | Snow015 | `#9b9f8e` |
| `volcanic` | Rock031 | `#2e2e2b` |

- Each file is the asset's `1K-JPG` `_Color.jpg`, re-encoded as a 1024 × 1024 JPEG at quality
  75 (about 0.8 MB) and saved as `packages/app/public/mats/<mat>.jpg`. Vite copies `public/`
  into `dist/` as is, and the server already serves `dist/`.
- `packages/app/public/mats/LICENSE.md` names each file's source asset and URL
  (`https://ambientcg.com/view?id=<asset>`) and the licence, CC0 1.0. A unit test checks that
  every mat in `MATS` has a file under 1 MB and a line in `LICENSE.md`.
- The base colours are the textures' average colours, rounded. They stand in while loading,
  so the switch to the texture is barely visible.
- *Alternatives:* Poly Haven (also CC0, but fewer flat ground surfaces at 1K); fetching textures
  at build time (rejected: the build would need the network, and a moved asset would break
  it); 2K textures (rejected: about 3 MB each, with no visible gain at table distance).

### 3. The "Table" menu (`mat.menu`, `mat.choose`, `shell.toolbar`)

- `shell/table-menu.tsx`: a shadcn `DropdownMenu` named "Table", placed between the "Game" and
  "Select" menus in `toolbar.tsx`. Its content is a `DropdownMenuLabel` "Mat" and a
  `DropdownMenuRadioGroup` with one `DropdownMenuRadioItem` per mat in `MAT_ORDER`. The value
  is the store's current `table.mat`, read through `useTable` (`renderer/game-store-hooks.ts`).
- `onValueChange(mat)` dispatches `{ type: "table.set-mat", args: { mat } }` only when `mat`
  differs from the current mat.
- The menu is not disabled in measure mode or during drags (a drag holds the pointer, so the
  menu can't be opened anyway). Later table setup (size presets, deployment aids) joins this
  menu.

### 4. The table top is its own material, textured from a cache (`mat.render`, `mat.fallback`)

- `table-mesh.tsx` keeps one `BoxGeometry` and passes an array of six materials. Index 2 is
  the top face (`+y` in Three's box face order). The other five share an edge material in
  `TABLE_EDGE_COLOUR` (`#3a2f25`, a dark board colour, in `colours.ts`). `TABLE_COLOUR` is
  removed.
- The top is a `MeshStandardMaterial` with `roughness: 1` and `metalness: 0` (matte). With a
  texture loaded: `color` white, `map` the texture. Otherwise: `color` the mat's base colour
  and `map: null`.
- Tiling: `wrapS = wrapT = RepeatWrapping`, `repeat = (width / 300, depth / 300)`,
  `colorSpace = SRGBColorSpace`, and anisotropy at the renderer's maximum. The box top's UVs
  already run from the west edge (u = 0) and the south edge (v = 0), so tiles start at the
  south-west corner. The texture's `name` is `mat:<id>`, which tests read.
- `renderer/mat-textures.ts`: `createMatTextures(load)` returns `{ get(mat), subscribe }`.
  `get` returns `{ status: "loading" | "ready" | "failed", texture? }` and starts a load on the
  first call for a mat. Each mat is loaded at most once per page (`mat.fallback`: no retry).
  `load(url)` defaults to `TextureLoader.loadAsync` on `${import.meta.env.BASE_URL}mats/<mat>.jpg`.
  A `useMatTexture(mat)` hook subscribes, so the mesh re-renders when its texture arrives.
- The cache comes from a React context, `MatTexturesProvider`, which `App` sets up, so
  `App` takes an optional `matTextures` prop like `files`. Browser tests pass a fake whose
  `load` resolves with a 1 × 1 `DataTexture` or rejects at once.
- The texture is independent of the theme. Only the background follows the theme
  (`theme.scene`).
- *Alternatives:* R3F's `useLoader` with Suspense (rejected: Suspense hides the table until
  the texture arrives, and a failed load throws to an error boundary instead of falling back);
  a `ShaderMaterial` (rejected: the standard material already gives matte lighting).

### 5. Where scenarios are proved

| Scenarios | Layer |
|---|---|
| `state.model`, `state.initial`, `state.command-model`, `state.bases`, `state.remove-stands#all`, `state.set-mat`, `state.mat-default`, `file.format#example` | core unit |
| `MATS` covering every mat, files and licence lines (supports `mat.catalog`) | app unit |
| `mat.catalog`, `mat.menu`, `mat.choose`, `mat.render#loaded-game`, `mat.render#theme`, `mat.fallback`, `shell.toolbar` | browser (fake texture loader) |
| `mat.render#default` with the real texture | e2e (production build): the `table` top's map is `mat:grass` and `/mats/grass.jpg` returned 200 |

## Risks / Trade-offs

- [About 4 MB of JPEGs in the repository] → fetched one at a time, only when used. Larger
  sets (pack mats) will come from the server or a CDN, not the repo.
- [Tiling repeats visibly on a 6 × 4 ft table] → the chosen textures are low-contrast. The
  repeat size is one constant, and a second sample at another scale can blend it away later
  without a spec change.
- [A slow network shows the base colour first] → the colour is the texture's average, so the
  switch is mild. That is the intended `mat.fallback` behaviour.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Open the "Table" menu and pick each mat. Undo and redo the change, save the game, reload, and
load the file back. `yarn start` serves the production build at http://localhost:8080.

## What this adds to `docs/architecture.md`

- **Core:** `model/mat.ts`, `commands/table-set-mat.ts`, and `table.mat` with its decode
  default.
- **App:** `logic/mats.ts`, `renderer/mat-textures.ts` (with the `matTextures` prop on `App`),
  `shell/table-menu.tsx`, and the table's six-material box (`TABLE_EDGE_COLOUR`).
- **Assets:** `packages/app/public/` exists, with `mats/` and its `LICENSE.md`.
