# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Tokens**, **Terrain**
(`terrain.move`'s clamp), **Geometry** (`footprintsOverlap`, circle footprints), **Selection
is units or stands**, the **Edges** (`drag-input-edge.ts`, `measure-input-edge.ts`,
`picker.ts`), **Stores**, **Tokens on screen** and the Tokens panel in **Shell**. What this
change touches:

- `GameStateSchema` is a `z.strictObject` whose exact encoding appears in many scenarios
  (`state.model#example`, `file.format#example`, `autosave.storage#format`, the token ones).
- `logic/selection.ts`'s `Selection` is `{ kind: "units" | "stands"; ids }`, and
  `reduceSelection` takes `StandHit`s. Box, Select all, Delete, Q/E, the handles and the
  token panel all read it.
- `logic/measure.ts`'s `Anchor` is a point or a stand, resolved against the game on each
  render.
- `token-layer.tsx` and `token-preview.ts` already draw discs on the ground with `groundPose`
  and follow previews.

## Goals / Non-Goals

**Goals:**
- Loose tokens are game state, changed only by commands, so undo, redo, save, load, autosave
  and (later) online play need nothing new.
- Existing games and every existing exact JSON stay byte-identical: no file version bump
  (`loose.state#none`).
- A loose kind is data (a core ID plus an app catalogue entry), like unit token kinds.

**Non-Goals:**
- Sizes per token or per kind. `LOOSE_DIAMETER = 40` is one constant in core, so a later
  change can turn it into a per-kind or per-token size.
- Moving tokens during terrain mode, and any rule acting on coverage.

## Decisions

### 1. An optional top-level list (`loose.token`, `loose.state`)

- `core/src/model/loose-tokens.ts`: `LOOSE_KINDS` (a `const` tuple in loose catalogue order),
  `AREA_KINDS` (a `ReadonlySet`), `LOOSE_DIAMETER = 40`, `LooseTokenSchema =
  z.strictObject({ id, kind, position: PointSchema, number: z.int().min(1).max(99).optional() })`
  and `LooseTokensSchema`, a `.min(1)` array. `PointSchema` is terrain's whole-mm point.
- `GameStateSchema` gains `looseTokens: LooseTokensSchema.optional()` after `rolls`. The
  `superRefine` that checks IDs are unique across stands, units and terrain adds loose tokens,
  reporting at `looseTokens.<i>.id`.
- The field is **absent, never `undefined`**, when empty, as with unit `tokens`: a helper
  `withLooseTokens(state, list)` deletes the key for an empty list, so in-memory states equal
  decoded ones and `state.model#example` is unchanged.
- *Alternatives:*
  - Always writing `"looseTokens":[]`, like `terrain` and `rolls`. Rejected: it changes the
    text of `state.model#example`, `file.format#example` and `autosave.storage#format`, and
    every test that compares against them. `token.optional` set the precedent.
  - Loose tokens as terrain pieces of new kinds. Rejected: terrain is edited only in terrain
    mode, while tokens move during play. Terrain also has a facing and sizes, and it is clipped
    at the edge and drawn over the ground, all of which tokens don't need.
  - Stand-like entities (a base, a unit of one). Rejected: they would block stands, join
    coherency and overlap checks, and show up in every unit tool.
  - 0.1 mm positions (`PositionSchema`). Rejected: tokens aren't laid out from other
    positions, so whole mm (as terrain uses) is enough and keeps `by` an integer.

### 2. Commands (`loose.commands` … `loose.remove`, `loose.unique-ids`)

- One module per command in `core/src/commands/`: `loose-add.ts`, `loose-move.ts`,
  `loose-set-number.ts` and `loose-remove.ts`, dispatched from `apply-command.ts` with the
  exhaustive switch. List checks (`invalid-loose-list`, `loose-not-found`) live in
  `loose-checks.ts`, as `terrain-checks.ts` does for terrain.
- `loose.move` reuses the clamp of `terrain.move`: the range is computed per axis over every
  listed token so the offset is cut once, and all tokens keep their relative places.
  `terrainMoveRange` and `clampTerrainOffset` in `terrain-move.ts` move to
  `model/table-offset.ts` as `tableMoveRange(table, points)` and `clampTableOffset(table,
  points, by)`, taking positions rather than pieces, and both commands call them.
- `loose.set-number` with the current value succeeds with an equal state, like
  `unit.set-token`. The app never sends it (buttons are disabled at the ends).
- The ID check: today `repeatedId` (`unit-checks.ts`, used by `unit.add`, `unit.group` and
  `unit.ungroup`) collects stand and unit IDs, and `terrain-add.ts` collects terrain, stand
  and unit IDs on its own. One `idsInUse(state)` in `model/game-state.ts` returns stands,
  units, terrain and loose tokens, and `repeatedId`, `terrain.add` and `loose.add` all use it.
  As a side effect `unit.add` now also refuses a terrain piece's ID, which the decoder already
  rejects, so no valid game changes.
- `loose.add` carries the whole token, with the new ID and the objective's number decided by
  the app, so `apply` stays deterministic (architecture: commands carry intent only).

### 3. Coverage is computed, not stored (`loose.cover`)

- `core/src/model/loose-tokens.ts`: `looseFootprint(token)` is a `circle` footprint of radius
  20 at the token's position. `coveringTokens(state, stand)` returns the area tokens, in
  `looseTokens` order, whose footprint `footprintsOverlap` the stand's (the GJK test on
  footprints shrunk by 0.05 mm, so touching doesn't count). `coveredStandIds(state)` maps it
  over the stands, with a bounding-circle reject first. It lives in core because an AI or
  rules engine will want it later.
- The app calls it per frame only while a preview is running (on the previewed state). It
  calls it otherwise only when the game changes, so a game with hundreds of stands pays
  nothing per frame at rest.

### 4. Catalogue and art (`loose.kinds`, `loose.render`)

- `app/src/logic/loose-catalog.ts`: `LOOSE_CATALOG: Record<LooseKind, { name, colour, glyph }>`,
  glyphs as SVG path data in a 24 × 24 view box drawn for this repo, like `token-catalog.ts`.
  A unit test checks names, colours and glyphs are distinct.
- `renderer/loose-disc-art.ts`: a 256 × 256 canvas texture per `(kind, number)`, cached: the
  disc in the kind's colour, a white ring, the glyph in white through `Path2D`, and the number
  in a badge when present. It shares the drawing helpers of `token-disc-art.ts`.
- `renderer/loose-layer.tsx`: one `loose:<id>` mesh per token (a 64-segment cylinder 40 mm
  across, 1 mm thick), each subscribing to its token, placed with `groundPose` at its centre.
  A token at list index i is lifted by 0.02 × i mm so stacked discs never z-fight. A stand's
  base is opaque and `STAND_HEIGHT` (3 mm) tall from the ground, so it hides the part of a
  1 mm disc under it with plain depth testing. `userData.shown` holds the drawn number, for tests.

### 5. Selection gains a third kind (`loose.select`, `select.click`)

- `Selection.kind` becomes `"units" | "stands" | "loose"`. `reduceSelection` takes a new hit
  kind: `{ type: "click" | "grabbed"; hit: StandHit | LooseHit | null; … }`. A `LooseHit`
  replaces a units or stands selection, and a `StandHit` replaces a loose selection. Shift
  toggles within the loose kind. `boxed` and `all` always produce a units or stands selection,
  so they replace a loose one (`loose.select#box-and-all`). `pruned` gains `looseIds`.
- Every reader that switches on `kind` must handle `"loose"`. `selectedStandIds` and
  `turnTarget` return nothing for it, so highlights, Q/E and the rotate and wheel handles need
  no other change. `panelUnit` returns null.
- *Alternative:* a separate `looseSelection` store beside the stand selection. Rejected: "never
  mixed" would then be a rule kept by every writer of two stores instead of a type.

### 6. Picking (`loose.select`, `loose.drag`, `loose.label`, `loose.measure`)

- `picker.ts` gains `looseAt(screenPoint)`: it intersects the `loose:` meshes. The callers ask
  for a stand first and fall back to `looseAt`, so a stand wins. Among loose hits, the highest
  list index wins. Discs keep `raycast` enabled; unit token discs and pips stay unpicked.
- `hover-store.ts` gains `looseId` (set only when no stand is hovered). It drives the cursor
  (`drag.cursor`) and `loose-label.tsx` (`data-testid="loose-label"`), projected like
  `unit-label.tsx` through `screen-label.ts`.

### 7. Dragging (`loose.drag`, `loose.cover-outline`)

- `drag-input-edge.ts` gets a third drag subject beside units and Alt-stands. A press on a
  `LooseHit` dispatches `grabbed` to the selection, and moving reduces in a new pure
  `logic/loose-drag.ts`: offset = pointer − press point, rounded to whole mm and clamped with
  the same `clampTableOffset` as the command, so the preview equals the result. Release
  applies `loose.move`; Escape cancels. Shift has no straight-line meaning for tokens; it only
  adds at the press.
- A token drag reports itself as active to the camera, as stand and terrain drags do, so the
  edges pan (`camera.edge-pan`) and the preview follows the table point under the pointer.
- The preview moves the `loose:` meshes directly, as stand previews do, and publishes the
  previewed positions to `drag-store.ts`. That way `covered-layer` can recompute coverage on
  the previewed state.
- No ghost, line or distance label for tokens (not asked for). Coverage during stand drags
  uses the previewed stands the drag store already has.

### 8. Covered outlines (`loose.cover-outline`)

- `stand-mesh.tsx` adds a `stand-covered:<id>` outline, a new `OutlineStyle` in
  `COVER_COLOUR` (`colours.ts`, distinct from selection amber, warning and focus). It is joined
  to `DRAWN_PARTS` so stand previews move it. The set of covered stands comes from a small
  `covered-store.ts` fed by the game store and the drag store. Each stand subscribes to its own
  flag, keeping the "each stand subscribes only to itself" rule.

### 9. Measuring (`loose.measure`)

- `Anchor` gains `{ kind: "loose"; tokenId }`. `measure-input-edge.ts` asks the picker for a
  stand, then a loose token, then the table. `resolveRuler` and the ring use `looseFootprint`
  wherever they use a stand's footprint (the shared `footprintDistance` and `support`), and
  the "anchored entity is gone" pruning covers loose tokens.

### 10. The panel, labels and Delete (`loose.panel-add`, `loose.panel-number`, `token.label`, `delete.selected`)

- `logic/loose-panel.ts`: `nextObjectiveNumber(game)` (the lowest of 1–99 no objective has,
  or undefined), `addLooseArgs(kind, focus, table, id, game)` (rounded, clamped, numbered) and
  the Number row model. Unit-tested. `shell/tokens-panel.tsx` renders the "On the table"
  section below the wound rows. New IDs come from `nanoid` through an injectable `newId`, as
  in `add-unit.ts` and `add-terrain.ts`. After the dispatch the shell sends the selection an `addedLoose` event.
- `logic/unit-label.ts` appends the "Under …" parts from `coveringTokens`.
- `stand-keys-edge.ts` and the "Edit" menu's "Delete" item (`shell/edit-menu.tsx`) add the loose case: one `loose.remove`.

### 11. Test bridge

- `window.__wargaming` gains `getLooseDiscs()`: for each disc, `{ id, kind, x, y, diameter,
  shown, bottom, up }` in table mm, read from the scene. `getSelection` already returns the
  tagged selection, which now includes `"loose"`.

## Risks / Trade-offs

- [The third selection kind touches every selection reader] → the exhaustive `switch` on
  `kind`, with TypeScript's never-check, lists each reader. Unit tests of `reduceSelection`
  cover every transition in `loose.select#click`.
- [A stand on a token hides it entirely when the base is wider than 40 mm] → accepted: the
  hover label and the panel still find it, and the player can move the unit. Sizes per kind
  are a later change.
- [Coverage on every preview frame costs GJK per stand] → the bounding-circle reject first,
  and the cost only applies while dragging.
- [Picking order stand-then-token can make a token under a big base unreachable] → the same
  answer as above: move the stand, or later, a list in the panel.

## Migration Plan

None. The field is optional and absent in every existing save; old files load unchanged, and
games that use loose tokens don't load in an older build (`invalid-shape` at `looseTokens`),
as with every additive change so far.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Open "Tokens", click "Add Objective" and "Add Blast", drag the blast over the stand, and hover
the stand to read "Unit 1 · Under Blast". `yarn start` runs the production build at
http://localhost:8080.

## Open Questions

None.
