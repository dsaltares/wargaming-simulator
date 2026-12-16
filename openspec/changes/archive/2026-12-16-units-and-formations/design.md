# Design

## Context

Builds on `docs/architecture.md` (walking skeleton, stands on the table, measuring). The parts
this change touches:

- `core`: `model/game-state.ts` (`table`, `stands`), one module per command in `commands/`,
  `apply-command.ts`, `new-game.ts`, and the geometry in `model/` (`footprint`, `clamp`,
  `overlap`, `distance`, `placement` with `moveGroup`, `rotateStand` and `findFreeSpot`).
- `app`: `logic/selection.ts` (a list of stand IDs), `logic/drag.ts`, `logic/rotate.ts`,
  `logic/delete-selected.ts`, `logic/custom-stand.ts`; the edges `drag-input-edge.ts`,
  `rotate-controller.ts` and `stand-keys-edge.ts`; `shell/add-stand-menu.tsx`,
  `custom-stand-dialog.tsx`, `base-presets.ts`, `add-stand.ts`, `toolbar.tsx` and
  `test-bridge.ts`.
- In `app`, "units" already means measuring units (`units-store.ts`, `logic/units.ts`, the
  "Units" menu). New modules here are named `unit-…` or `formation-…`, never `units-…`.

## Goals / Non-Goals

**Goals:**
- Unit rules (layout, centre, coherency, refill, placement) live in `core` as pure functions, so
  that later regiment moves, list import, networking and an AI reuse them. The commands and the
  app's previews call the same functions, so a preview always equals the command's result.
- Existing geometry (overlap, distance, measuring, rendering) keeps working on stands unchanged.
- Every `state.*` scenario is a unit test in `core`, and every `unit.*` dialog rule is a unit
  test over pure logic in `app/src/logic/`.

**Non-Goals:**
- Save-file migration. No saved games exist yet. A state without `units` simply fails to
  decode.
- Performance work for large armies. Linear scans over units and stands are fine at the 100s of
  stands a table holds.

## Decisions

### 1. Stands keep their positions; units reference them (`state.model`)

- `GameState` becomes `{ table, stands, units }`. New `model/unit.ts` holds `UnitSchema`,
  `FormationSchema` (a discriminated union on `type`: `close-order` | `skirmish`) and
  `UnitNameSchema`. Cross-field rules (unique IDs across stands and units, stand membership,
  close-order layout) go in the `GameStateSchema` `superRefine`, with the paths the spec
  names.
- Every stand keeps an integer `position` and `facing`, even in close order. Footprints,
  overlap, distance, measuring and `stand-mesh.tsx` stay as they are.
- *Alternatives:* units nested inside stands (rejected: membership is a list property, and
  slot order needs an ordered list on the unit); close-order stands with no position, derived
  from a unit anchor (rejected: every geometry and render path would need a "placed stand" view,
  and derived positions would be fractional, breaking `state.integers`); a separate `formations`
  list (rejected: formation is one-to-one with a unit).

### 2. Close order is derived, then rounded (`state.close-order`, `state.unit-centre`)

- New `model/formation.ts`:
  - `slotCentres(anchor, facing, base, files, count)` returns slot centres rounded with
    `roundMm`, using `sinF`/`cosF`.
  - `unitCentre(unit, stands)` and `unitFacing(unit, stands)`.
  - `layoutCloseOrder(state, unit)` re-seats every stand from slot 0.
  - `checkCloseOrder` is used by the decoder and by `unit.add` (`formation-mismatch`,
    `mixed-bases`).
- Rounding each slot moves a stand up to 0.5 mm per axis, so neighbours in a turned block can
  cross by up to about 0.7 mm. That is why `state.overlap` skips pairs within one close-order
  unit. A helper `blocks(a, b, state)` answers "do these two stands' overlaps count", and
  `overlapsAnother`, `moveGroup` and the rotate contact search use it instead of comparing
  every pair.
- *Alternatives:* a finer grid (tenths of a mm) for close-order stands (rejected: it changes
  `state.integers` for every stand); laying slots out from a rounded centre instead of slot 0
  (rejected: removing the front-left stand would shift the whole block).

### 3. Commands

New modules in `commands/`, one per type, each exporting its args schema and `apply`, and
dispatched in `apply-command.ts`:

- `unit-add`, `units-move`, `unit-rotate`, `units-remove`, `unit-group`, `unit-ungroup`,
  `unit-rename` and `unit-formation`.
- `stand-add` is deleted. `stand-move`, `stand-rotate` and `stands-move` gain the
  `stand-in-close-order` check. `stands-remove` gains membership pruning and the refill
  (`model/formation.ts` `refill(unit, removedIds)`, returning the new `standIds`, with
  `layoutCloseOrder` re-seating the stands).
- `units.move` expands to its stands and calls the existing `moveGroup`/`withGroupMoved`.
- `unit.rotate` generalises `rotateStand`'s step search in `placement.ts`. The new
  `rotateUnit(state, unitId, target)` steps Δ by 0.1° the shorter way. For each candidate Δ it
  builds the turned stands: close order turns slot 0 and re-lays it out; skirmish turns each
  centre about the unrounded centroid. It checks the table and `blocks`, and returns the
  closest free step to the target, else no change. `stand.rotate` keeps its own path.
- `unit.group` and `unit.formation` share `placeNewUnit(state, stands)`. It lays the stands out
  if close order, then searches offsets with the same ring order as `findFreeSpot`, which is
  generalised from one probe stand to a set of stands. Returns `no-room` when nothing is free.
- New IDs and names always arrive in `args` (`unit.add`, `unit.group`, `unit.ungroup`). Default
  names, and the names Ungroup generates, are app logic (`unit.default-name`,
  `unit.edit-menu`).
- *Alternatives:* making all movement unit-level and dropping `stand.*` (rejected: skirmish
  needs single-stand moves, and the measuring/test-bridge scenarios use them); one
  `unit.update` command with optional fields (rejected: commands carry intent, and a log of
  `unit.rename` reads better for undo and replays).

### 4. Coherency (`state.coherency`)

`model/coherency.ts` `inCoherency(unit, stands)` uses `standDistance` with a 0.01 mm
allowance. It is O(n²) per unit, fine at skirmish sizes (≤ 30 stands). The app computes it per
unit with a memo keyed on the unit and its stands' object identity. Stands are replaced only
when they change, so an unchanged unit costs nothing per frame.

### 5. Selection becomes units or stands (`select.*`)

- `logic/selection.ts`: `Selection = { kind: "units"; ids } | { kind: "stands"; ids }` (IDs in
  selection order). Events carry `standId`, `unitId`, `shift` and `alt`.
- `pruned` takes the state's unit and stand IDs.
- Derived helpers: `selectedStandIds(selection, state)` for highlighting and dragging, and
  `turnTarget(selection, state)` (a unit, a stand that may turn alone, or none) for the handle and
  Q/E.
- Alt is read from the pointer event's `altKey`. On macOS that is Option. In Windows Firefox a
  lone Alt press opens the menu bar on release, so the drag edge calls `preventDefault` on Alt
  `keyup` while the pointer is over the canvas.
- The test bridge's `getSelection()` returns this tagged shape.

### 6. Drag, turn and keys (`drag.move`, `rotate.*`)

- `logic/drag.ts` keeps its shape and works on a list of stand IDs. The edge decides which
  command to emit from the selection kind: `units.move` (offset) for units, and
  `stand.move`/`stands.move` for stands, or nothing (`drag.alt#close-order`).
- `rotate-controller.ts` and `logic/rotate.ts` take a `turnTarget`. The handle position comes
  from `unitCentre`, plus the support of the unit's footprints along the facing
  (`support(footprint, 0)` from `model/support.ts`, maximum over stands) plus 15 mm. The
  preview calls `rotateUnit` from core.
- `stand-keys-edge.ts`: Q/E use `turnTarget`. Delete emits `units.remove` or `stands.remove`
  (`logic/delete-selected.ts`).

### 7. Shell: dialogs, menu and label (`unit.*`, `shell.toolbar`)

- No new dependency or shadcn component: `dialog`, `dropdown-menu`, `radio-group`, `input` and
  `label` are vendored already, and the Base field is a `dropdown-menu` picker like today's
  "Add stand" menu.
- `logic/unit-form.ts` is the pure form model shared by the three dialogs: fields, defaults,
  validation messages, mm conversion via `logic/units.ts`, and building `unit.add` / `unit.group`
  / `unit.formation` args. `logic/unit-names.ts` holds `defaultUnitName` and `ungroupNames`.
- `shell/add-unit-dialog.tsx` replaces `add-stand-menu.tsx`, `custom-stand-dialog.tsx` and
  `add-stand.ts` (deleted, with their tests). `base-presets.ts` stays.
  `shell/group-dialog.tsx`, `shell/edit-unit-menu.tsx`, `shell/rename-unit-dialog.tsx` and
  `shell/formation-dialog.tsx` are new.
- Placement (`unit.add-place`): the app builds the layout with `slotCentres` (skirmish uses the
  staggered 3/4 rows of `unit.skirmish-layout`), offsets it to the focus, and calls the generalised `findFreeSpot`
  for the set. Then it dispatches `unit.add`.
- `renderer/unit-label.tsx` (`data-testid="unit-label"`) is a DOM label projected each frame,
  like `measure-label.tsx`. A new `hover-store.ts` holds the hovered stand, fed by the drag
  edge's existing hit test on `pointermove`.
- `stand-mesh.tsx` adds an outline named `stand-warning:<id>`. `colours.ts` gains
  `WARNING_COLOUR: Record<Theme, string>` (light `#dc2626`, dark `#f87171`), distinct from the
  selection's amber.
- *Alternatives:* a side panel listing units (rejected for now: no unit list is specified yet,
  and the toolbar keeps the 3D view full-size); a right-click context menu (rejected:
  right-drag orbits the camera, and the click/drag split would need its own spec).

### 8. Testing

| Spec | Layer |
|---|---|
| `state.*` | `core/test` unit tests, including decode paths |
| `unit.default-name`, `unit.add-dialog` validation, `unit.add-place` layout | `app/test/unit` over `logic/unit-form.ts`, `logic/unit-names.ts` |
| `select.*`, `drag.move`, `rotate.*`, `delete.selected` logic | `app/test/unit` reducers; browser tests for pointer, Alt and keys |
| dialogs, menu, toolbar order, label, warning outline | `app/test/browser` |
| `table.webgl-missing`, `shell.browsers#engines` | existing browser and engine tests, updated |

Scenario fixtures such as "the 7-stand regiment of `state.close-order#layout`" become shared
builders in `core/test/fixtures.ts`, imported by the app tests through the existing
`@wargaming/core` path.

## Risks / Trade-offs

- [Rounding jitter in turned close-order blocks] → Up to 0.5 mm per stand, invisible at table
  scale. The skipped intra-unit overlap keeps commands from tripping on it.
- [Repeated `unit.rotate` on skirmish units drifts relative positions by rounding] → At most
  0.5 mm per turn per axis. Accepted until undo exists; regiment moves will turn close order
  only.
- [Alt conflicts with OS shortcuts (Linux window managers use Alt+drag to move windows)] →
  Documented in the README's controls. If it bites, a later change can add a toolbar toggle; the
  selection model already separates units from stands.
- [Large change to `table-view` interactions] → Tickets split core (model, commands) from app
  (selection, edges, shell) so each PR stays reviewable. The first ticket changes the state
  shape and the new game together with the app code that reads them, so `main` keeps working;
  the rest build on it.
- [The follow-up `regiment-composition` modifies requirements added here] → It is specced only
  after this change is archived (the spec gate needs an archived base).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Then click "Add unit", add a 10-stand close-order regiment, drag it, turn it with E, Alt+click
a stand and press Delete to see the rear rank refill. Add a skirmish unit, Alt+drag one stand
away to see the coherency outline, and hover it to read its name.

## Open Questions

None.
