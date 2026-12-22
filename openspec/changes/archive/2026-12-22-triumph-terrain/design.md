# Design

## Context

Builds on `docs/architecture.md`, mainly **Terrain**, **Terrain in the app** and **Terrain on
screen**. What shapes this change:

- An area is an outline filling Width × Depth, so an edge piece needs only a new outline.
- `TERRAIN_KINDS` is the one catalogue. Generic offers every kind and a pack lists its own, so new
  kinds reach Generic by themselves.
- The irregular outlines don't fill their Width × Depth: at 4 × 4 MU, `blob-1` is 2.9 MU across. The
  rulebook's minimum is "across in all directions", so checking Width and Depth isn't enough.

## Goals / Non-Goals

**Goals:**
- Every type in rules 14.2 to 14.4, at the sizes of 15.3 to 15.6.
- The size limits as data that the terrain wizard can reuse.

**Non-Goals:**
- Tilting or shaping the ground beyond today's flat-topped hills.

## Decisions

### 1. The kinds are shared, the names and limits are Triumph!'s (`terrain.catalog`, `pack.terrain*`)

- The nine kinds go in the shared `terrain-kinds.ts` and `terrain-catalog.ts`: a marsh is a marsh in
  any game, and the user wants them in Generic.
- Triumph!'s names, types, default sizes and limits go in `logic/triumph/terrain.ts`, with the check
  of `pack.terrain-across`, and its form in `logic/triumph/terrain-form.ts` and
  `shell/triumph/terrain-form.tsx`. Shared code asks one function per question
  (`terrainLabel(gameId, kind)`), as `DEFAULT_PRESETS` in the "Add unit" dialog does.
- `river`, `wood`, `field` and `rough` stay as they are and get another name in Triumph!, so existing
  games keep working.
- *Alternatives:* a second set of kinds for Triumph! (rejected: duplicate looks and models, and
  existing pieces would be orphans); names in the pack's schema (rejected for now: it would change
  `pack.data`, which `triumph-camps` is also changing, and nothing loads packs at runtime yet).

### 2. Edge pieces are an outline (`terrain.flat-side`, `terrain.edge-place`)

- `half-oval` and `shore` join `OUTLINES`; `hasFlatSide(outline)` is the only test the rest needs.
  The flat side is at the back, so facing 0 lies on the near edge and the piece points inwards.
- `model/terrain-edge.ts` in core has `edgePose(table, edge, size, along)`. Adding, snapping and the
  wizard all use it.
- Whole-mm positions can put a flat side up to 0.5 mm past the edge. That part is clipped, which is
  why the rounding goes towards the edge: no gap shows.
- The minimum size drops from 50 to 20 mm, for coasts 1.5 MU deep and edge pieces 2 MU deep. The
  maximum rises to 3600 mm, the longest table edge. Generic's form keeps its own limits.
- A coast's front moves between its full depth and three quarters of it, so at 1.5 MU it is never
  under the rulebook's 1 MU.
- *Alternative:* an `edge` field on the piece (rejected: two facts, facing and field, that can
  disagree).

### 3. Hills (`ground.height`, `pack.crest`)

- `hillShape` measures the distance to the outline without its flat side, so an edge hill is highest
  at the table edge. `hill-geometry.ts` closes the cut with a vertical face.
- The rules say hills slope up to a crest line. Ours have a flat top, which stands need, so the crest
  is a drawn line. It comes from `groundHeight`'s shape, and `renderer/triumph/` draws it.

### 4. Looks (`terrain.looks`)

- New scatters in `terrain-scatter.ts`. The village needs a minimum distance between items, so
  `samplePoints` gains one; when the houses don't all fit after its attempts, it keeps those that do.
- Reeds, lilies and palms come from the Kenney Nature Kit, already used and CC0; houses are the KayKit
  ones. Every new file gets a line in `terrain/LICENSE.md`. The 8 MB budget stands; today's folder is
  1.6 MB. Dunes, fords and pools are built from shapes.
- The small bridge is the existing `bridge(0)` recipe, fitted to 20 × 60 mm.
- Nine new thumbnails, made as the others were. "Nature" now has 24 tiles, so the gallery scrolls.

### 5. Order of work

The core kinds, outlines and placing come first. The looks, the Triumph! form, the coast form and the
crest line don't depend on each other after that.

## Risks / Trade-offs

- **Old Triumph! tables hold pieces of illegal sizes.** → They stay and can be moved; the dialog
  asks for a legal size when they are edited.
- **A 45° steep hill tilts the stands on its slope a lot.** → It is one of three heights, and can be
  lowered in the dialog.
- **A stream must reach the table's edge** and is drawn by hand. → Points off the table are already
  moved onto its edge.

## Sources

Triumph! rules 14 (types, and which are open, difficult or impassable), 15 and its Table 2 (sizes),
26.6 (edge pieces lie along the board edge), 26.7 and 26.8 (streams and coasts), and "crest line" in
the movement and shooting articles. The widths of irregular outlines were measured with
`outlinePolygon` itself.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". Choose Add › Add terrain: fifteen tiles,
from "Gentle hill" to "Ford". Pick "Steep hill", set Size to "Large" and Shape to "Edge", and click
"Add": half a hill with a dark crest line lies on the nearest table edge. Drag it along the edge and
it stays on it. Add a "Coast" on the left, then draw a "Stream" and drop a "Ford" on it.
