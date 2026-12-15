# Design

## Context

Builds on `stands-on-the-table`, now archived (`openspec/changes/archive/2026-12-15-stands-on-the-table/design.md`).
The code it extends:

- `core/src/model/`: `footprint.ts` (`footprint(stand)` gives a tagged `polygon`, `circle` or
  `ellipse`), `overlap.ts` (GJK on shrunk footprints, with private support functions per shape),
  `trig.ts`, `clamp.ts`.
- `app/src/logic/`: pure reducers (`drag.ts`, `rotate.ts`, `selection.ts`, `camera-input.ts`,
  `theme.ts`, `turn-keys.ts`), unit tested with plain data.
- `app/src/renderer/`: thin input edges attached in `table-view.tsx` (`attachCameraInput`,
  `attachDragInput`, `attachStandKeys`), `key-owners.ts` (`keyBelongsElsewhere`),
  `selection-store.ts`, `stand-mesh.tsx`, `rotate-handle.tsx`, `three-mapping.ts`.
- `app/src/shell/`: `toolbar.tsx`, `theme-menu.tsx`, `app-store.ts`, `test-bridge.ts`;
  `app/src/theme/theme-choice.ts` reads and writes `wargaming.theme` with `decodeJson`.

Measuring is view state, like the camera and the selection. It never dispatches a command.

## Goals / Non-Goals

**Goals:**
- The distance geometry lives in `core` with the overlap code, because later rules (charge
  reach, coherency, shooting range) need the same numbers.
- Every `measure.*` scenario about logic is testable with plain data. Only drawing, pointer and
  key scenarios need the browser.
- Adding measure mode leaves the stand interactions' code paths untouched: the existing edges
  are switched off, not rewritten.

**Non-Goals:**
- Distances that are bit-identical across browsers. Nothing synchronises a measurement yet; if a
  later rule needs that, its change specifies it.
- Measuring along paths, in 3D, or snapping to base features.

## Decisions

### 1. Distance geometry in core (`state.distance`)

- The support functions in `overlap.ts` (polygon, circle, ellipse) move to a new
  `model/support.ts`, exported with a `support(footprint, slack)` builder. `overlap.ts` keeps
  its behaviour and calls it with `OVERLAP_SLACK_MM`.
- New `model/distance.ts`:
  - `footprintDistance(a, b)` returns `{ distance, onA, onB }`. It runs the GJK distance
    algorithm (Gilbert–Johnson–Keerthi, closest point of the Minkowski difference to the origin)
    with unshrunk supports. It keeps the simplex's barycentric weights, so the closest points on
    each shape come from the same weights applied to the support points that built the simplex.
    It stops when an iteration improves the distance by less than 10⁻⁶ mm, or after 64
    iterations. Polygons converge exactly in a few steps; circles and ellipses converge
    geometrically, well within 0.01 mm.
  - `pointDistance(footprint, point)` is the same algorithm with a point as the second shape.
  - If the origin is inside the difference (touching or overlapping), the distance is 0. For a
    point inside a footprint, both closest points are the point itself. For overlapping stands
    (only possible in a decoded state), both closest points are the midpoint of the centres.
  - `standDistance(a, b)` and `standToPoint(stand, p)` wrap these over `footprint(stand)`.
- Only `+ − × ÷` and `Math.sqrt` are used, so the determinism lint on `core` needs no exception.
- *Alternatives:* closed-form per shape pair (rect–rect, rect–circle, circle–ellipse…; rejected:
  six pairs of code, and ellipse–ellipse distance has no closed form); sampling ovals as
  polygons (rejected: a 128-gon is up to 0.02 mm off on a 105 mm oval, more than the scenarios
  allow); computing it in `app` (rejected: later rules need it in `core`).

### 2. Measure state and logic (`measure.mode`, `measure.ruler`, `measure.range`, `measure.lifetime`, `measure.clamp`)

`app/src/logic/measure.ts`, a pure reducer like `drag.ts`:

```ts
type Tool = "ruler" | "range";
type Anchor = { kind: "point"; at: PlanePoint } | { kind: "stand"; standId: EntityId };
type Measurement =
  | { tool: "ruler"; from: Anchor; to: Anchor }     // ends and distance via resolveRuler
  | { tool: "range"; from: Anchor; to: PlanePoint }; // radius from `from` to `to`; label at `to`
type MeasureState = {
  tool: Tool | null;               // null: measure mode off
  drag: { start: Anchor } | null;  // a measuring drag in progress
  shown: Measurement | null;
};
```

- `reduceMeasure(state, event, game)` handles `toggle(tool)`, `press(anchor | null)` (null: the
  press was off the table, so nothing starts), `move(pointer, hoveredStand | null)`,
  `release(moved)`, `escape` and `cancel`. The edge passes the table-plane point under the
  pointer. The reducer clamps it per axis to `[−W/2, W/2] × [−D/2, D/2]` (`measure.clamp`).
- `resolveRuler(game, start, end)`: stand–stand uses `standDistance`; stand–point and
  point–stand use `standToPoint`; point–point is the plain distance. An end anchor naming the
  start stand becomes a point anchor (`measure.ruler#same-stand`). The press point decides only
  *which* stand anchors the start; the drawn end is the closest point.
- Range: `radius` is `standToPoint(start, pointer)` or the point distance. `hoveredStand` is
  ignored (`measure.range#over-stand`).
- `toggle(t)`: same tool → `tool: null`; another tool or off → `tool: t`. Either way `shown`
  and `drag` are cleared (`measure.lifetime#off`).
- `escape`: with a drag, it cancels the drag and clears `shown`. Otherwise it clears `shown`, or
  turns the mode off if nothing is shown.
- `release(moved = false)` clears `shown` (a click clears).
- A `measureStore` (like `selectionStore`) holds the state next to the camera and selection
  stores. While measure mode is on, no stand can move, turn or be removed ("Add stand" still
  works and only appends), so a shown measurement never goes stale. A ruler keeps its anchors,
  not its ends, and is resolved against the game state on each render. If an anchored stand
  is gone (only through the test bridge's `setGame`), the measurement is cleared.

### 3. Pausing the stand tools (`measure.exclusive` and the modified table-view requirements)

- `attachDragInput` and `attachStandKeys` take an `enabled()` callback that reads
  `measureStore`. When it returns false they ignore left-button presses, the hover cursor and
  Q/E/Delete/Backspace/Escape. The camera edge is untouched, so right-drag, Ctrl+left-drag,
  wheel, keys, Home and edge panning keep working.
- New `renderer/measure-input-edge.ts` (`attachMeasureInput`): on left press without Ctrl it
  raycasts stands (the same hit test as the drag edge, via a shared helper extracted from
  `drag-input-edge.ts`) and the table plane, and dispatches to `measureStore`. Pointer capture
  and the window-level release mirror the drag edge, so a release outside the window still ends
  the drag. As a `FrameEdge` it re-dispatches `move` each frame while dragging, so edge panning
  carries the free end along (`measure.clamp#edge-pan`). It sets the canvas cursor to
  `crosshair` while measure mode is on and hands the cursor back to the drag edge when it turns
  off (`measure.exclusive#cursor`).
- New `renderer/measure-keys-edge.ts`: `KeyM`/`KeyR` by `event.code` (`measure.mode#azerty`)
  and Escape, behind `keyBelongsElsewhere` and the drag edges' `busy()`. Escape in measure mode
  goes to the measure store, never to the selection.
- The rotate handle's visibility and the "Delete" button's `disabled` also read the measure
  store.
- *Alternatives:* one combined pointer edge for drag and measure (rejected: rewrites tested
  code for a mode switch); measuring with a held modifier (rejected by the user: a tool toggle).

### 4. Rendering (`measure.ruler`, `measure.range`)

- `renderer/measure-mesh.tsx` draws the shown measurement, or the live one while dragging,
  0.5 mm above the table, in a theme-aware colour (`colours.ts` gains `measure`, cyan
  `#0891b2` light / `#22d3ee` dark):
  - Ruler (`measure-ruler`): a flat strip 1.5 mm wide between the two ends, with a 3 mm dot at
    each end.
  - Ring (`measure-ring`): a closed line through 256 points `support(footprint, 0)(d) + r·d`
    for unit directions `d` at equal angles. That is exactly the boundary of the footprint
    grown by `r` (its Minkowski sum with a circle). A rect gets straight sides with round
    corners, a circle a circle, an oval its parallel curve. From a point, a circle. The ring is
    not clipped to the table.
- The label is a DOM element (`data-testid="measure-label"`), absolutely positioned over the
  canvas. A frame edge projects its anchor each frame: the ruler's midpoint, or the range's
  `to`. It is not part of the WebGL scene, so its text is crisp and tests can read it.
- *Alternatives:* drei's `Html` (rejected: a new dependency for one label); a text texture in
  the scene (rejected: blurry at distance, and tests can't read it).

### 5. Units (`measure.format`, `measure.units`, `measure.units-storage`)

- `app/src/logic/units.ts`: `UnitsSchema = z.enum(["in", "cm"])`, `formatDistance(mm, units)`
  = `(Math.round(mm / 25.4 * 10) / 10).toFixed(1) + '"'` or
  `(Math.round(mm / 10 * 10) / 10).toFixed(1) + " cm"`. `loadUnits`/`saveUnits` mirror
  `theme-choice.ts` under `wargaming.units`, defaulting to `"in"`. Unlike the theme, nothing
  needs it before the bundle runs, so there is no inline script.
- `shell/units-menu.tsx`: a shadcn `DropdownMenu` with a `DropdownMenuRadioGroup`, like
  `theme-menu.tsx`. A `unitsStore` holds the choice so the label re-renders on change.

### 6. Toolbar (`shell.toolbar`, `measure.mode`)

- "Ruler" and "Range" are shadcn `Button`s (`variant="ghost"`, `size="sm"`) with
  `aria-pressed`, placed after "Delete". "Units" sits between "Reset view" and "Theme".
- *Alternative:* a shadcn `ToggleGroup` (rejected: a new component, and it doesn't support
  clicking the pressed item to turn everything off without a workaround).

### 7. Testing

- Core: unit tests for every `state.distance` scenario, plus a property test of random stand
  pairs and points against a dense-polygon oracle (within 0.05 mm for ovals).
- App logic: `reduceMeasure`, `resolveRuler` and `formatDistance` with plain data, including
  the click-clears, Escape and toggle sequences.
- Browser (vitest browser mode, Chromium): every `measure.*` scenario with pointer or keys, and
  the modified `shell.toolbar`, `select.*`, `drag.*`, `rotate.*` and `delete.selected`
  scenarios. The test bridge gains `getMeasurement(): { tool, shown, dragging } | null`, which
  returns the reducer's state with resolved ends and ring points, and `measure-ring`'s vertex
  positions for "the ring passes within 1 mm of…" checks. Scenarios with a "close view" set
  the camera with `setCamera` (pitch 0°, distance 500 mm), so one CSS pixel is about 0.55 mm.
  Their distances sit at least 1 mm from a label's rounding boundary.
- The Firefox and WebKit smoke file adds one ruler drag between two stands and checks its label.

## Risks / Trade-offs

- [GJK distance on ellipses converges slowly near tangency] → a 10⁻⁶ mm improvement stop and a
  64-iteration cap; the property test checks accuracy across random oval pairs.
- [Labels that round differently from a hand calculation near a tenth's midpoint] → the label
  uses one formula (`measure.format`). Pointer-driven scenarios keep clear of midpoints.
- [Two edges listening to the same pointer events] → each edge checks the measure store first,
  and only one acts on a left press. A browser test drives a full drag in each mode.
- [M or R might later be wanted for game actions] → they go by `event.code` in one place
  (`measure-keys-edge.ts`); rebinding is a spec change.

## How to run it

From a fresh checkout:

```sh
corepack enable && yarn install && yarn dev
```

Then open http://localhost:5173. Add a few stands, press M and drag from one stand to another
to measure base to base. Press R and drag out from a stand to see its range ring. Switch
between inches and centimetres in "Units". The production-like run is still `yarn start`
(http://localhost:8080).
