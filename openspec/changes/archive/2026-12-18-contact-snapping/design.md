# Design

## Context

See proposal.md for why. This builds on `docs/architecture.md`, in particular:

- Core `model/placement.ts`. `moveGroup` clamps a group's offset to the table and steps it back
  to the free step closest to the target (`state.contact`). `turnUnits` → `turnedStands` turn
  units about a point: a close-order unit turns its first stand with `turnPoint` and lays the
  rest out with `closeOrderLayout`, and a skirmish unit turns each centre.
- Core `model/wheel.ts`. `wheelFrame(units, stands)` is the F/R-aligned rectangle around a set
  of units: front-left, front-right, rear-left and rear-right corners.
- App `logic/drag.ts`. `reduceDrag` is a pure reducer. Its `move` event computes the group's
  `delta` with core's `moveGroup` (or `straightOffset` with Shift), so the preview is exactly
  what `units.move` will do. `drawnPosition` offsets dragged stands by `delta`.
- App `renderer/drag-input-edge.ts` feeds pointer and key events (Shift is read live through
  `shift(held)`) to the reducer, and `drag-store.ts` publishes the drag state to the meshes,
  the move feedback and the test bridge.
- App `renderer/units-store.ts` with `logic/units.ts` (`loadUnits`, `saveUnits`) is the
  pattern for a remembered choice.

## Goals / Non-Goals

**Goals:** a pure, deterministic snap search in core, so the preview and the command agree
exactly; one command per drag; no change to saved games or to existing commands' JSON.

**Non-Goals:** snapping in any other interaction (proposal: out of scope); spatial indexing (a
table holds tens of units, so checking every edge pair is cheap); configurable distances.

## Decisions

### 1. `units.move` gains an optional `turn` (`state.move-turn`)

`UnitsMoveSchema.args` gains `turn: z.strictObject({ about: PointSchema, by: TurnSchema })
.optional()`. `TurnSchema` (whole tenths, −1800 to 1800) moves from `units-wheel.ts` to a shared
place. With no `turn`, nothing changes: same code path and same canonical JSON, because an
absent optional key is not encoded. With `turn`:

1. `turnedStands` turns each listed unit about `turn.about` by `turn.by`, with no stepping.
   This is the same code as `units.wheel`, so `state.turn-aligned` holds.
2. A new `moveGroupFrom(state, turned, by)` runs `moveGroup`'s clamp and step-back with the
   turned stands as the starting place. Steps that leave a stand off the table count as not
   free. With no free step, step 0 included, the command returns the state unchanged.

`invalid-turn` and `invalid-position` are checked before anything moves
(`state.move-turn-errors`).

Alternatives considered:
- **A new `units.place` command.** This is cleaner on paper, but `state.unit-commands` lists
  the unit commands "exactly" and is at the spec's length limit. The drag would also need two
  release paths. A move that may also turn is what a snap is.
- **`unit.rotate` then `units.move`.** This makes two history steps, so one undo would leave a
  half-snapped unit. `unit.rotate` also turns about each unit's own centre, so a group can't
  turn as one.

### 2. Contact edges and the snap search live in core

New `packages/core/src/model/contact.ts`:

```ts
type ContactEdge = { a: Point; b: Point; outward: number };          // outward: tenths, 0–3599
contactEdges(unit: Unit, stands: readonly Stand[]): ContactEdge[]    // req: snap.edges
findSnap(state, unitIds, delta, options: { axis?: number }): Snap | null
type Snap = { turn: number; about: Point; by: Point; contact: { from: Point; to: Point } }
```

- **Edges.** A close-order unit's edges are the four sides of `wheelFrame([unit])`. A skirmish
  unit's edges are each rect stand's four footprint sides; round and oval stands have none.
  `outward` is the unit's or stand's facing plus 0, 900, 1800 or 2700 (front, right, rear,
  left). It is exact in tenths, so "opposite within 5°" is an integer test: with
  d = (target.outward − dragged.outward) mod 3600, |d − 1800| ≤ 50, and the turn is d − 1800.
- **Search.** `findSnap` takes the group offset that `moveGroup` (or `straightOffset`) gave.
  For every pair of a dragged edge (moved by `delta`) and an edge of an unselected unit that
  pass the angle test:
  1. Turn the dragged edge by `turn` (the angle difference, in tenths) about its midpoint M.
  2. Gap g = (M − T.mid) · n, where n is the target edge's outward unit vector. The pair
     passes only if 0 ≤ g ≤ 5.
  3. Move M by −g·n. Then the along-edge shift s is the smallest in absolute value of
     (T.min − D.min), (T.max − D.max) and (T.mid − D.mid), measured along the target edge, if
     |s| ≤ 5; otherwise s is 0 (`snap.align`).
  4. Drop the pair if the edges then share 1 mm or less.
  5. The result is `by` = delta + the rigid motion's translation, rounded to 0.1 mm, and
     `about` = M rounded to 0.1 mm.

  Candidates are sorted by |M's motion|, then |turn|, then target unit order in `state.units`,
  then dragged unit order. The first one is taken whose real result is free: `apply` of the
  `units.move` it implies leaves every dragged stand exactly where the snap puts it, so no
  stepping happened. This reuses the command and needs no second overlap check.
- **Rounding.** Positions are 0.1 mm, so a touching pair can come out up to about 0.07 mm
  overlapping. That is inside `state.overlap`'s 0.1 mm tolerance. To stay robust, if the
  rounded result is not free, the search retries it once with `by` pushed 0.1 mm along −n.
  The spec allows edges up to 0.2 mm apart.
- **Shift** (`options.axis`, `snap.straight`): only pairs with turn 0 whose target `outward`
  is `axis` or `axis + 1800`. s is always 0, and the gap closes along the axis.

Alternatives considered:
- **Snap in the app layer.** That would duplicate geometry that core already owns (frames,
  footprints, overlap), and the preview and command could drift apart.
- **Snapping to free positions and then calling `moveGroup`.** `moveGroup` steps back up to
  1 mm on contact, which is the very gap this change removes.

### 3. The drag reducer carries the snap (`snap.contact`, `snap.release`, `snap.skip`)

- `DragEvent` `move` gains `snap: boolean`: the toggle is on and neither Ctrl nor Meta is held.
  The drag edge tracks Ctrl and Meta like Shift, with a `snapKeys(held)` that re-runs the last
  move. Ctrl at press still orbits the camera (`camera.orbit`), because the drag never starts.
- The `dragging` state gains `snap?: Snap`, set by `nextDelta` from `findSnap` only for unit
  drags (`grabbed.kind === "units"`), never for `held`, `swap` or Alt drags.
- `drawnPosition` becomes `drawnStand(state, stand, game) → { position, facing }`. With a snap
  it returns the stand from the same core transform the command applies (a pure helper
  exported next to `moveGroupFrom`), so drawn equals applied. The stand meshes, ghosts' origin
  and `move-feedback.ts` use it. The move line ends at the grabbed stand's drawn centre.
- `moveCommand` emits `units.move` with `by: snap.by` and, if `snap.turn !== 0`,
  `turn: { about: snap.about, by: snap.turn }`. Otherwise it emits `by: delta` as today.

### 4. The "Snap" toggle and its store (`snap.toggle`, `snap.storage`)

`logic/snap-choice.ts` (`loadSnap` and `saveSnap`, JSON `true`/`false`, anything else means
on) and `renderer/snap-store.ts` follow `units-store.ts`. `shell/snap-toggle.tsx` is a toolbar
button with `aria-pressed`, placed after "Tokens". The drag edge reads `getSnap()` at each move.

### 5. Contact line (`snap.contact-line`)

`snap.contact` gives the shared stretch: the overlap of the two edges after the snap, on the
target edge. `move-feedback-mesh.tsx` draws it as a line just above the table, in the theme's
accent colour, like the move line. The test bridge's `getMoveFeedback()` gains
`contact: { from, to } | null`.

### 6. Tests

- Core vitest: `state.move-turn*` and the `findSnap` geometry behind each `snap.*` scenario.
- App unit (`test/unit/drag.test.ts`): `snap.contact`, `snap.align`, `snap.choice`,
  `snap.straight` and `snap.release` through `reduceDrag`, checking drawn stands and the
  command.
- Browser (`test/browser/`): `snap.skip#keys` (Ctrl, then Meta), `snap.skip#off`,
  `snap.toggle`, `snap.storage`, `snap.contact-line`, `shell.toolbar#measure-controls` and one
  end-to-end drag (`snap.release#move`).

## Risks / Trade-offs

- [Existing browser or unit tests drag a unit to within 5 mm of another unit's rect edge, and
  now snap] → The spec scenarios were checked and none do. A test that breaks this way is
  fixed by moving its target, not by turning snapping off globally.
- [Snapping fights a player who wants a 2 mm gap] → 5 mm is small at normal zoom, and
  Ctrl/Cmd or the toggle turn it off. The contact line shows when a snap is taken.
- [A close-order unit with a short rear rank snaps by its full frame, so a stand may touch the
  empty corner] → This is accepted. It matches how wheeling treats the block (`state.wheel-frame`).
- [Cost: pairs × candidates × `apply` per pointer move] → Edges are filtered by angle and a
  5 mm gap before any `apply`, and in practice only a handful of candidates reach it.

## How to run it

```
yarn install && yarn dev
```

Open http://localhost:5173. Add two units with 40 × 20 mm bases ("Add unit"), turn one to
face the other (Q/E), and drag it toward the other. Within 5 mm it jumps into contact, a contact
line shows along the touching edges, and releasing applies one undoable move. Try it side by
side and back to back, slightly turned, with Shift, with Ctrl/Cmd held, and with the "Snap"
toggle off.
