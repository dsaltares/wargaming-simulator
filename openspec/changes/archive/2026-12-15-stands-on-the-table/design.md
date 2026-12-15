# Design

## Context

Builds on `table-walking-skeleton`, now archived (`openspec/changes/archive/2026-12-15-table-walking-skeleton/design.md`
is the baseline: packages, pure core, `codec.ts`, the determinism lint on
`packages/core/src/**`, thin R3F edges, the test bridge). The code as built that this change
extends:

- `core/src/model/`: `base.ts` (`BaseSchema`, a discriminated union with only `RectBaseSchema`,
  and `FacingSchema`), `geometry.ts` (`Mm`, `PointSchema`, `SizeSchema`, `PlanePoint`),
  `clamp.ts` (`roundMm`, `clampStandPosition`, and a `baseHalfExtents` switch that ignores
  facing), `game-state.ts` and `ids.ts`.
- `core/src/commands/`: `command.ts`, `command-result.ts` (`CommandError`), `stand-move.ts`;
  `core/src/apply-command.ts`, `game-store.ts`.
- `app/src/logic/drag.ts` (`DragState` with `standId`, `offset`, `start`, `preview`;
  `reduceDrag`; `drawnPosition`), `app/src/renderer/drag-input-edge.ts` (`attachDragInput`),
  `stand-mesh.tsx` (names `stand:<id>`, `stand-front:<id>`), `scene-access.ts`
  (`getScene`), and `app/src/shell/test-bridge.ts` (`getState`, `getCamera`, `setCamera`,
  `commandCount`), `toolbar.tsx`, `theme-menu.tsx`; shadcn `button` and `dropdown-menu` are
  installed.

What it adds is mostly geometry in `core` (turned footprints, overlap, stepping back from a taken end) and
interaction in `app` (selection, group drag, rotate handle, keys, toolbar).

## Goals / Non-Goals

**Goals:**
- One geometry module in `core` used by every command and every preview, so a preview always
  equals the command's result (as `clampStandPosition` does today).
- Geometry that is bit-identical in every engine, without lint exceptions.
- Every new scenario testable with plain data, without a canvas, except those about drawing and
  pointer or key input.

**Non-Goals:**
- A general physics or collision library; continuous collision for arbitrary paths.
- Performance beyond a few hundred stands.

## Decisions

### 1. Data model (`state.model`, `state.bases`, `state.command-model`)

- In `model/base.ts`, `BaseSchema`'s union gains `RoundBaseSchema { shape, diameter }` and
  `OvalBaseSchema { shape, width, depth }`, `z.strictObject` with `Mm.positive()` sizes like
  `RectBaseSchema`. Zod reports an unknown tag at `…base.shape` and an
  extra key at its own path, as the scenarios expect.
- `GameStateSchema` gets a `superRefine` that reports the second stand with a repeated ID at
  `stands.<i>.id` with `invalid-shape`.
- New command modules in `core/src/commands/`: `stand-rotate.ts`, `stand-add.ts`,
  `stands-move.ts`, `stands-remove.ts`, each exporting its args schema and `apply`. The
  `CommandSchema` union and the exhaustive `switch` in `apply-command.ts` grow accordingly.
  `standIds` is `z.array(StandIdSchema)` in the schema. Emptiness and repeats are checked in
  `apply` (`invalid-stand-list`), not in the schema, so a decoded command and a command built
  in code fail the same way.
- New error codes: `invalid-facing`, `invalid-base`, `duplicate-id`, `off-table`,
  `stand-overlap`, `invalid-stand-list`. They are added to the `CommandError` union.
- *Alternatives:* a single `stand.place { position, facing }` command (rejected: a turn and a
  move have different contact rules, and undo labels read better per intent); `stand.move`
  with a list instead of `stands.move` (rejected: it would change the skeleton's
  `stand.move` JSON and its scenarios); `stand.remove` for one stand (rejected: deleting a
  selection must be one command, so one undo step later).

### 2. Deterministic trigonometry: rounded `Math.sin` with a proven margin (`state.trig`)

- `core/src/model/trig.ts` exports `sinF(facing)` and `cosF(facing)` for integer facings
  0–3599. At module load it fills two `Float64Array(3600)` caches with
  `roundTrig(Math.sin(f * Math.PI / 1800))` (and cos), where `roundTrig(v) = Math.round(v * 1e9)
  / 1e9 + 0` (the `+ 0` turns `-0` into `0`).
- **Why this is deterministic.** ECMAScript doesn't require `Math.sin` to be correctly rounded,
  but engines' results stay within a few ulp (about 10⁻¹⁵) of the true value. The argument
  `f * Math.PI / 1800` uses only IEEE 754 basic operations, so it is identical everywhere.
  Measured over all 3,600 facings, no unrounded sine or cosine comes closer than 3.0 × 10⁻¹³ to
  a 9-decimal rounding midpoint (the closest is facing 1462). Any two engines whose results
  differ by less than that round to the same value. `state.trig#margin` asserts a 10⁻¹³ margin
  in CI, so a failure there would show the margin no longer holds. 9 decimals is 10⁻⁶ mm of
  error across the whole table.
- **Lint.** The skeleton's design anticipated this. In `biome.json` (not a protected path), the
  `packages/core/src/**` override that loads `core-determinism.grit` is split in two: one
  override keeps the `noRestrictedGlobals` list for all of `core/src/**`, and a new one loads
  the plugin with `"includes": ["packages/core/src/**", "!packages/core/src/model/trig.ts"]`.
  This way only the Grit plugin skips `trig.ts`, and `Date`, `JSON` and the others stay banned
  there. Biome overrides replace option lists rather than merging them, so the split keeps the
  `codec.ts` override after both. The ticket confirms with a spike that `Math.sin` is still
  flagged in any other core file. Every other module calls `sinF`/`cosF`.
- *Alternatives:* a generated table of correctly rounded literals (`BigInt` arithmetic in a
  script; rejected: more code and a generator to maintain, for precision we don't need);
  `@stdlib/math-base-special-sin` (a pure-JS fdlibm port, deterministic by construction;
  rejected: a tree of small dependencies for 3,600 values); 12 decimals (rejected: the closest
  value is 3.7 × 10⁻¹⁶ from a midpoint, within engine error); 6 decimals (works, with a wider
  margin, but 10⁻⁶ of 1 m is 1 µm and adds needless error in turned footprints).

### 3. Geometry: footprints, extents, overlap (`state.footprint`, `state.on-table`, `state.overlap`)

New modules in `core/src/model/`, plain functions over plain data:

- `footprint.ts`: `footprint(stand)` returns a tagged shape in table coordinates: `{ kind: "polygon",
  points }` for rects (4 corners), `{ kind: "circle", centre, r }` and `{ kind: "ellipse",
  centre, a, b, cos, sin }` (`a` half-width, `b` half-depth, the axes turned by the facing).
  Local `(u, v)` (u across the front, v toward it) maps to `(x, y) = (cx + u·cos f + v·sin f,
  cy − u·sin f + v·cos f)`.
- `clamp.ts`: `baseHalfExtents` takes the facing and gives `ex`, `ey`: for rects `w/2·|cos| + d/2·|sin|` and
  `w/2·|sin| + d/2·|cos|`; for round `d/2`; for ovals `√((w/2·cos)² + (d/2·sin)²)` and
  `√((w/2·sin)² + (d/2·cos)²)`. A new `onTableLimits(table, base, facing)` rounds each limit
  with `roundMm` exactly as `clampAxis` does today, and `clampStandPosition` uses it.
- `overlap.ts`: **overlap** is a boolean GJK intersection test on footprints shrunk by 0.05 mm
  (`OVERLAP_SLACK_MM`). Each shape provides an exact support function: polygon (max vertex),
  circle (`c + (r − 0.05)·d̂`) and ellipse (the analytic support point of an ellipse with
  semi-axes `a − 0.05`, `b − 0.05`). Touching shapes therefore end up 0.1 mm apart and never
  overlap, and shapes crossing by more than 0.1 mm always do (`state.overlap`). GJK has at
  most 32 iterations; if it doesn't converge, the result counts as overlap (the safe side).
  Only `+ − × ÷` and `Math.sqrt` are used, all exactly specified by IEEE 754, so every engine
  agrees.
- A broad phase skips pairs whose bounding circles (centre distance against the sum of the
  half-diagonals) are apart, so GJK only runs on neighbours.
- *Alternatives:* SAT over polygons, with ovals as 64–128-gons (rejected: each pair costs
  65k operations at 128 sides, and the polygon error eats into the 0.1 mm band); exact
  ellipse-ellipse intersection (rejected: a quartic, with fragile numerics); a library such
  as `detect-collisions` (rejected: it uses `Math` trigonometry internally, so it isn't
  deterministic).

### 4. Ending short of an overlap (`state.contact`, `state.move-stand`, `state.move-group`, `state.rotate-stand`)

Only the end of a move or turn is checked; what lies between is ignored.

- `core/src/model/placement.ts` holds `moveGroup(state, ids, by)`, which both commands use:
  `stand.move` calls it with one ID and `by = clamp(to) − centre`, after clamping. Clamping a
  group intersects each member's on-table delta range per axis (`[minX − x, maxX − x]`); these
  are integers because positions and limits are.
- If the clamped delta leaves the group free (each member against every non-member, with the
  broad phase), the move is done. Otherwise it steps back from the target: `k = n−1 … 0`, where
  `n = ceil(|delta|)`, with each step's delta `roundMm(delta · k / n)`, and returns the first
  free step. `k = 0` is where the group started, which is free in any state the commands made.
  If even that overlaps (a decoded state), the delta is 0 and the command succeeds unchanged.
  Most moves end at the target, so the walk only runs when the end is taken. It usually stops
  within a base's length of the target.
- `rotateStand(state, id, facing)` does the same with facings. It walks back from the target
  one tenth at a time toward the current facing along the shorter way (`diff = (target −
  current + 3600) mod 3600`; the turn is clockwise if `diff ≤ 1800`), and stops at the first
  facing whose on-table limits include the centre and whose footprint overlaps nothing.
- `findFreeSpot(state, base, facing, from)` serves `add.place`. It tries `from`, then
  candidates on a 5 mm grid in rings of growing Chebyshev radius, sorted by Euclidean distance
  within a ring (ties: lower y, then lower x). It returns the first candidate that is on the
  table and free, or `null`. The grid guarantees a result within 5/√2 ≈ 3.5 mm of the true
  nearest free spot. It is pure and deterministic, but it lives outside `applyCommand`: the
  app calls it and puts the result in `stand.add`'s args, as with new IDs.

### 5. Selection and view logic (`select.*`, `drag.*`, `rotate.*`)

- `app/src/logic/selection.ts`: `Selection` is a readonly array of stand IDs, in the order they
  were selected. A pure `reduceSelection(sel, event)` handles `click(id | null, shift)`,
  `escape`, `added(id)` and `pruned(stateIds)`. A small view store, `selectionStore`, holds it
  next to the camera store. It subscribes to the game store and prunes removed IDs
  (`select.highlight#removed`).
- `reduceDrag` (in `logic/drag.ts`) gains the selection. On press over a stand it decides the
  group (the stand alone, the selection plus the stand with Shift, or the selection if the
  stand is in it). `DragState.dragging` replaces `standId` with `standIds` (the group, the
  grabbed stand first) and `preview` with `delta`, keeping `offset` and `start` (the grabbed
  stand's). `drawnPosition` returns `stand.position + delta` for every stand in the group.
  Each pointer move computes `target = pointer − offset − start` (rounded to mm) and sets
  `delta` to what `moveGroup` on the game state gives for `by = target`. The preview is
  therefore exactly the command's result (`drag.contact`). Release emits `stand.move` (one ID,
  `to = start + drawnDelta`) or `stands.move` (`by = drawnDelta`) if the delta isn't zero. A
  press and release without movement is a click, which goes to `reduceSelection`.
- `app/src/logic/rotate.ts`: `reduceRotate(state, event, game)`, the same shape as
  `reduceDrag`. The bearing is `atan2(dx, dy)` in degrees (`Math` is fine in `app`), mapped to
  tenths with `Math.round(deg × 10) mod 3600`, or to multiples of 150 with Shift. The preview
  calls `rotateStand` on the game state from the turn's start. Release emits `stand.rotate` if the facing
  changed.
- Input edges: `attachDragInput` now also hit-tests the rotate handle, before stands, and
  hands handle presses to the rotate reducer. A new `attachStandKeys` listens on `window` for
  `KeyQ`/`KeyE` (by `code`, as `camera.key-layout` does), `Delete`/`Backspace` (by `key`) and
  `Escape`. It applies the camera's rule for ignoring keys inside menus, dialogs and form
  controls.

### 6. Rendering (`table.render`, `select.highlight`, `rotate.handle`)

- Rect bases stay boxes. Round and oval bases are one shared `CylinderGeometry(0.5, 0.5, 3,
  64)` scaled to `(width, 3, depth)` or `(d, 3, d)`, so the plan bounding box is exact within
  0.01 mm. The group's rotation is `rotation.y = −facing·π/1800`, since core's clockwise
  facing seen from above is negative about Three's up axis.
- Front marker (`stand-front:<id>`, red `#c0392b`): for rects the existing thin box on the
  front edge; for round and oval bases a 90° `RingGeometry` arc strip 2 mm wide on the top
  face, centred on the front.
- Highlight (`stand-selected:<id>`, amber `#f5b301`): a flat outline 1.5 mm outside the base
  (the same shape, scaled), drawn just above the table, with `visible` set from the selection
  store.
- Rotate handle (`rotate-handle`): a 4 mm sphere at handle height 3 mm on a 1 mm stem from the
  base's front, in the highlight colour. Its hit radius is 6 mm.
- Every stand component subscribes to its own stand and to whether it is selected, so a
  selection change re-renders only the stands it touches.

### 7. Toolbar (`shell.toolbar`, `add.*`, `delete.*`)

- shadcn/ui `DropdownMenu` with `DropdownMenuLabel` group headings for "Add stand". The presets
  are one constant array in `app/src/shell/base-presets.ts` (label → base), the only place the
  sizes live until data packs replace them.
- shadcn/ui `Dialog`, `RadioGroup` and `Input type="text" inputMode="numeric"` for "Custom
  stand". A field is valid when it matches `^[0-9]+$` and is 1–300; validity is a pure
  function, unit tested.
- The "No free space…" message is a shadcn/ui `Sonner` toast (new shadcn component, no new
  runtime library beyond `sonner`, which shadcn installs).
- "Delete" is a `Button` disabled from the selection store.

### 7a. No WebGL 2 (`table.webgl-missing`)

- The `canvas.getContext("webgl2")` probe in `renderer/webgl.ts` moves up from `table-view.tsx`
  to `shell/app.tsx`, which renders either the message page or the toolbar and table view. The
  theme provider stays outside both, so the message follows the theme.
- The existing `[table.webgl-missing#message]` browser test in `app/test/browser/scene.test.tsx`
  drops its theme-menu step and asserts that no toolbar buttons exist.

### 8. Testing

- Core: unit tests for every `state.*` scenario, including the full-table sweeps for
  `state.trig#symmetry` and `#margin`.
- App logic: `reduceSelection`, `reduceDrag` and `reduceRotate` tested with plain data. Browser
  tests (vitest browser mode, Chromium) cover the `table.render`, `drag.*`, `select.*`,
  `rotate.*`, `add.*` and `delete.*` scenarios through the test bridge (`shell/test-bridge.ts`),
  which gains `getSelection()` and `setGame(state)` (a test-only replacement of the store's
  state, the way `setCamera` is test-only). `commandCount()` already counts applied
  commands; the bridge also records the last command's `type` so scenarios can check which
  command was applied.
- The Firefox and WebKit smoke file adds one turn with E and the `state.trig#margin` sweep,
  so the margin is checked against Chromium's, Firefox's and WebKit's own `Math.sin`.

## Risks / Trade-offs

- [GJK on near-touching shapes is numerically delicate] → the 0.05 mm shrink keeps touching
  shapes 0.1 mm apart; non-convergence counts as overlap; property tests check random pairs
  against a dense polygon oracle outside the 0–0.1 mm band.
- [A future engine's `Math.sin` could be less accurate than 3 × 10⁻¹³] → no engine is
  anywhere near that today (fdlibm and system libms are within a few ulp). The margin sweep
  runs in all three engines in CI, so a regression fails a test instead of desynchronising
  peers.
- [Stepping back from a taken end can cost up to ~2,200 steps per pointer move] → it only
  runs when the end is taken, usually stops within a base length, and the broad phase limits
  each step to neighbours. Previews run once per animation frame, not once per pointer event.
- [`findFreeSpot` on a crowded table scans many candidates] → only on a click, and capped at
  the table's 5 mm grid (~89k candidates, each with a broad phase).
- [Saved or decoded states can contain overlapping stands] → out of scope here, since decoding
  checks only the shape. Save and load will decide.

## How to run it

From a fresh checkout:

```sh
corepack enable && yarn install && yarn dev
```

Then open http://localhost:5173, use "Add stand" to place a few bases, click and Shift+click to
select, drag them into each other, and turn one with its handle or Q/E. The prod-like run is
still `yarn start` (http://localhost:8080).
