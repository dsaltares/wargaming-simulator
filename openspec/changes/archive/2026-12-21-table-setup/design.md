# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Loose tokens** (the
optional-list pattern), **Terrain on screen** (draping and edge clipping), **Camera**
(`clampFocus`, `initialCamera`, `trayRect`), **Stores**, and the **Shell**'s "Game" menu and
dialogs. What this change touches:

- `GameStateSchema.table` is `{ width, depth, mat }`, sizes only `> 0`, and nothing changes
  them: `newGame()` sets 1829 × 1219.
- The rest of the app already reads the size from state. `useEdgePlanes(table)` in
  `terrain-layer.tsx` moves its four clipping planes when the table changes, `clampFocus`,
  `zoomAt`, `initialCamera` and `trayRect` take a `Size`, and the table mesh is drawn from
  state. So a resize only needs the camera hooks of §6.
- `drape-geometry.ts` already has `polygonMesh` (`ShapeUtils.triangulateShape`), `pathMesh`,
  `refine` and `drapedGeometry`, the pieces a draped zone or line needs.
- `table-menu.tsx` holds the Mat radio group, and menus own their dialogs' open state (TBR §4).

## Goals / Non-Goals

**Goals:**
- Table size and deployment are game state, changed only by one command, so undo, redo,
  save, load, autosave and later online play need nothing new.
- Existing games and every existing exact JSON stay byte-identical (`deploy.state#none`).
- The data model is the one `deployment-drawing` will edit: zones and lines carry IDs and
  free-form outlines, not map IDs.
- A map is data in one place, so game packs can supply maps later without new code.

**Non-Goals:**
- Storing which catalogue map was chosen. The state holds only the geometry, so a custom
  drawing and a catalogue map look the same, and packs can rename maps freely.
- Circles or arcs in the model. Close Encounter's cut-out is 19 polygon points.
- Any rule that reads zones (deployment checks, sides).

## Decisions

### 1. `deployment` is an optional `{ zones, lines }` after `looseTokens` (`deploy.zone`, `deploy.line`, `deploy.state`)

- `core/src/model/deployment.ts`: `ZONE_SIDES = ["a", "b", "neutral"] as const`,
  `ZoneSchema` (`{ id, name, side, outline }`, outline 3–200 `PositionSchema` points, with a
  `superRefine` rejecting consecutive equal points, wrap-around included, at `outline.<i>`),
  `DeploymentLineSchema` (`{ id, from, to }`, a refine on `to`), and `DeploymentSchema`
  (`{ zones, lines }`, each `.max(100)`, a refine rejecting both empty at the object's path).
  Positions reuse the 0.1 mm `PositionSchema` that stands use.
- `GameStateSchema` gains `deployment: DeploymentSchema.optional()` after `looseTokens`. It is
  **absent, never `undefined`**, when empty, as with `looseTokens`: a `withDeployment(state,
  deployment?)` helper deletes the key. `idsInUse(state)` adds zone and line IDs, and the
  state's unique-ID refine covers them, so `deploy.state#invalid` reports
  `deployment.lines.0.id`.
- Name length is checked on the trimmed name (1–40, `name.trim().length > 0`), but stored as
  given, as unit names are.
- *Alternatives:* store a map ID plus a mirror flag (rejected: custom drawing needs geometry
  anyway, two representations would diverge, and pack maps could not be renamed); zones as
  a tagged union of rect, polygon and circle (rejected: every catalogue shape is a polygon, and
  one shape keeps the renderer and the later editor simple); top-level `zones` and `lines`
  fields (rejected: two optional fields where one group reads better in files).

### 2. One `table.setup` command for size and deployment (`setup.command`, `setup.command-errors`)

- `core/src/model/table-size.ts`: `TABLE_SIZE_MIN = 300`, `TABLE_SIZE_MAX = 3600`,
  `TableLengthSchema` (an integer in that range). It is used by the command only: the state's
  `table` keeps `> 0`, so no old file can fail to load.
- `core/src/commands/table-setup.ts`: `TableSetupArgsSchema = z.strictObject({ width, depth,
  deployment: DeploymentSchema.optional() })`. `apply` checks every stand with the existing
  `onTableLimits` (`state.on-table`), every terrain piece's and loose token's centre with the
  `onTable` check from `terrain-checks.ts` against the new size, then IDs against `idsInUse` minus the current
  deployment's own IDs. Without that subtraction, "Keep current" would fail with
  `duplicate-id`. It returns `{ ...state, table: { ...table, width, depth } }` through
  `withDeployment`. Added to `CommandSchema` and the exhaustive switch.
- *Alternatives:* separate `table.resize` and `deployment.set` commands (rejected: choosing a
  map sets both, and two commands would be two undo steps, or need a compound command the
  history doesn't have); clamping pieces onto a smaller table (rejected by the player: refuse
  and let them move pieces, since silent moves change the game).

### 3. Sizes and maps are app data in `logic/table-setup.ts` (`setup.sizes`, `deploy.catalog`, `deploy.zones-geometry`, `deploy.lines-geometry`, `deploy.mirror`)

- `SIZE_PRESETS`: `{ id, name, width, depth }[]` in spec order.
- `MAP_GROUPS`: `{ id, name, size?: presetId, maps: MapDef[] }[]`, where
  `MapDef = { id, name, mirrorable, layout(size) }` returns
  `{ zones: ZoneDraft[], lines: LineDraft[] }`, drafts without IDs. Zones are built by two
  helpers, `rect(name, side, x0, x1, y0, y1)` (outline from the south-west corner,
  anticlockwise) and `poly(name, side, points)`, and every coordinate goes through `inMm`
  (inches × 25.4, rounded to 0.1 mm) or `edge(size)` for the table's half sizes. Grids use
  `gridLines(size, columns, rows)`.
- Close Encounter's arc is a literal table of the 19 rounded points, checked by a unit test
  against `Math.cos` and `Math.sin`. This keeps peers byte-identical without depending on an
  engine's trig (`state.trig`'s concern).
- `mirror(layout)` maps (x, y) to (−x, y) and normalises −0 to 0. `withIds(layout, newId)`
  turns drafts into zones and lines with IDs from `core/model/ids.ts`.
- These shapes are what a game pack will carry later: a pack's map is `{ name, size,
  mirrorable, zones, lines }` data, and `layout` becomes "the pack's points".
- *Alternatives:* the catalogue in core (rejected: core holds no names or display data, as for
  mats and terrain); maps stored as fractions of the table (rejected by the player: distances
  must stay true inches).

### 4. The "Table setup" dialog (`setup.dialog`, `setup.dialog-choices`, `setup.dialog-apply`, `setup.dialog-validation`)

- `logic/table-setup-form.ts`: a pure form model, `{ size: presetId | "custom", width, depth,
  deployment: "keep" | "none" | mapId, mirror }` with `initialForm(game, units)`,
  `reduceForm(form, event)` (the size-follows-map and mirror rules), `fieldErrors(form,
  units)` (parsing as `terrain-form.ts` does: one decimal, range, `Math.round` to mm), and
  `setupCommand(form, game, newId)`, which returns the `table.setup` args or `null` for "no
  change".
- `shell/table-setup-dialog.tsx`: shadcn `Dialog` with `Select`s (the Deployment select uses
  `SelectGroup` and `SelectLabel` per catalogue group), two `Input`s, a `Checkbox` (vendored from shadcn/ui into `components/ui/checkbox.tsx`, on the
  `radix-ui` package already in use), and
  "Apply"/"Cancel". It dispatches through the game store, shows the `off-table` message
  inline under the buttons, and on success closes and calls §6's view reset when the size
  changed. `table-menu.tsx` owns its open state and adds the "Setup…" item and the
  "Show deployment" `DropdownMenuCheckboxItem`.
- *Alternatives:* submenus of radio items for size and map (rejected by the player: the
  custom size needs a form anyway, and size, map and mirror are one decision applied once).

### 5. Drawing (`deploy.render`)

- `renderer/deployment-layer.tsx` subscribes to `deployment` and the show-store, and draws
  one group per zone (`deploy-zone:<id>`) and line (`deploy-line:<id>`).
  - Zone fill: `refine(polygonMesh(outline))` through `drapedGeometry` at `groundHeight +
    0.2` mm, below terrain areas (`+ 0.5`), so a hill carries the zone and woods draw over
    it. A `MeshBasicMaterial` in the side colour, `opacity 0.25`, `transparent`,
    `depthWrite false`, and the terrain layer's `edgePlanes` (moved into a shared
    `useEdgePlanes` hook in `renderer/edge-planes.ts`).
  - Zone edge: `pathMesh` of the closed outline with half-width 1 mm, draped, opaque side
    colour.
  - Lines: `pathMesh([from, to], 1)`, draped, white, clipped by the same planes.
  - Label (`deploy-label:<id>`): a canvas texture of the name on a rectangle centred at the
    polygon's area centroid (shoelace formula, `logic/polygon-centroid.ts`), cap height 25 mm,
    facing up, its baseline along +x. The rectangle is `refine`d and draped like the edges,
    with UVs from each vertex's plan position in the rectangle, so a hill carries it. It is
    depth-tested with the edges' polygon offset and `alphaTest`, so terrain pieces, tokens
    and stands standing on it hide it, as they hide the zones.
  - No pick proxy: the picker never sees these objects, so presses fall through to the table
    (`deploy.render#not-picked`).
- Colours live in `logic/table-setup.ts` as `SIDE_COLOURS`, theme-independent like the mats.

### 6. The view follows the size (`setup.view`)

- `camera-store` gains `resetForTable(table)`. The dialog calls it after an apply that
  changes the size, which is the existing Home reset with the new table.
- A `useEffect` in the camera edge on `table.width`/`table.depth` re-runs `clampFocus`, which
  covers undo and redo. The tray needs nothing: `trayRect(table)` is already derived.

### 7. "Show deployment" is a view store in `localStorage` (`deploy.show`)

- `logic/show-deployment.ts`: `readShowDeployment(text)` (anything but `false` → `true`, via
  `decodeJson`) and the key `wargaming.show-deployment`, like `snap-choice.ts`. A small store
  next to the snap store. The dialog sets it to `true` when it applies a deployment.

## Risks / Trade-offs

- **Map geometry was read off images.** The Old World Rules Archive publishes its maps only
  as pictures (tow.whfb.app). The distances are printed on them. A few shapes were assumed
  from the drawing: Opposed Flanks' and Outflank's lines meet the table corners, and The Old
  World's Meeting Engagement runs corner to corner. A wrong guess is a data fix in one file.
- **Battle March's table is assumed to be 44 × 30".** This comes from the maps' 22" half-width
  and proportions. The preset can be corrected without touching the model.
- **Triumph! uses 20 mm MU (40 mm bases).** Other base widths need a custom size until packs
  land.
- **Transparent zones and terrain.** Zones sit 0.3 mm under flat terrain and write no depth,
  so draw order between them is stable. They can still blend oddly under a semi-transparent
  terrain piece, which no current piece is.
- **A piece can cover a zone's name.** Labels lie under terrain, tokens and stands like the
  zones, so a wood or token on a zone's centroid hides part of its name. Drawing the label
  over everything (`depthTest false`) was rejected: it painted the name over the pieces.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Then open Game › Table › Setup…, pick Battle March › Close Encounter with Mirror and Apply. The
table becomes 44 × 30" with the NE and SW quarters tinted. Undo, then try Grids › Thirds.
