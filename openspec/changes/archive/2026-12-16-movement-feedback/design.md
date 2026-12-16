# Design

## Context

Builds on `docs/architecture.md`, mainly the drag edge (UAF §5, §6; REG §5), the geometry in
`model/placement.ts` (UAF §3) and the measure label (MEA §4). The parts this change touches:

- `app/src/logic/drag.ts`: `reduceDrag` keeps `start`, `delta` (what the move command would
  give), `selected` (the pointer has moved), `held` and `swap`. A `move` event carries the
  table point and the hover stand, not modifiers.
- `app/src/renderer/drag-input-edge.ts`: the drag controller runs `follow()` at most once a
  frame (`stale`) and moves the dragged stands' Three objects directly (`createGroupDrawer`).
  No store publishes the drag. The rotate controller already tracks Shift live from
  `keydown`/`keyup` (`rotate.drag#precision`).
- `core/src/model/placement.ts`: `moveGroup` clamps each axis of the offset to the group's
  on-table range (`offsetRange`), then steps back toward (0, 0) to a free offset. Per-axis
  clamping slides a diagonal move along the edge, which a straight move must not do
  (`drag.straight#edge`).

## Goals / Non-Goals

**Goals:**
- A straight move is an ordinary `units.move`, `stand.move` or `stands.move` whose offset
  already lies on the line. The preview and the command still go through `moveGroup`, so they
  agree as before (`drag.clamp`).
- The ghosts, the line and the label are derived from the drag state by a pure function. They
  are unit-tested in `logic/` and only drawn by the renderer.

**Non-Goals:**
- A new command, or anything in `GameState`.
- Showing feedback for turns or for measure-mode drags.

## Decisions

### 1. `straightOffset` in core clamps along the line (`drag.straight`)

- `model/placement.ts` gains `straightOffset(state, ids, by, facing): Point`. It works out the
  unit direction D = (sinF(facing), cosF(facing)) (facing 0 is +y, clockwise) and the signed
  length t = by · D. It then limits t to the interval where t·D stays inside the group's
  `offsetRange` on both axes. An axis whose component of D is 0 sets no limit. Finally it
  returns `{ x: roundMm(t·Dx), y: roundMm(t·Dy) }`.
- The drag then calls `moveGroup(state, ids, straightOffset(…))` as usual. The offset is already
  in range, so the per-axis clamp changes nothing beyond rounding. The contact step-back scales
  the offset toward (0, 0), which stays on the line within 1 mm of rounding.
- It lives in core, not app. `offsetRange` is private there, and a later "advance" command
  or AI can reuse it. It uses only `sinF`/`cosF` and `+ − × ÷`, so the determinism plugin
  needs no exception.
- *Alternatives:* project in the app and let `moveGroup` clamp. Rejected: per-axis clamping
  slides the group along the edge, off the line. Or a new `units.advance` command with a
  distance. Rejected: no rule needs it yet, and a command with an offset already replays
  exactly.

### 2. The drag knows its axis and reads Shift on every move (`drag.straight`, `drag.move`)

- `startDrag` stores `axis: number`, the facing of the line. For a units drag it is
  `unitFacing` of the grabbed stand's unit (`state.unit-centre`); for a stands drag it is the
  grabbed stand's facing. It is fixed at the press, since nothing turns during a drag.
- `DragEvent`'s `move` gains `shift: boolean`. `nextDelta` uses
  `moveGroup(game, standIds, shift ? straightOffset(game, standIds, target, axis) : target)`.
  A swap drag ignores Shift.
- `drag-input-edge.ts` keeps the last Shift state from `pointermove`, `keydown` and `keyup`.
  It already listens to them for the rotate controller. A Shift change during a drag marks the
  preview stale, so the next frame redraws it with the pointer still (`drag.straight#live`).
  Shift at the press still goes to the selection as `grab.shift`, unchanged
  (`drag.move#shift-adds`).
- *Alternative:* fix the straight mode at the press. Rejected: the human chose live Shift, the
  same as the rotate handle's 15° snap.

### 3. `moveFeedback` derives what to draw (`drag.ghost`, `drag.distance`)

- New pure `app/src/logic/move-feedback.ts`:
  `moveFeedback(drag: DragState, game: GameState): MoveFeedback | null`, where
  `MoveFeedback = { ghosts: { standId, position, facing, base }[]; from: Point; to: Point;
  length: number }`. It returns null when idle, before `selected`, with `swap` set, or with
  `held` set. The ghosts are the dragged stands as the game state still has them. `from` is the
  grabbed stand's start, `to` is `from + delta`, and `length` is `Math.hypot(delta)` in mm.
- The drag controller publishes the drag state after each `reduce` to a new
  `renderer/drag-store.ts` (`getDrag`, `subscribe`, `set`), next to the hover store. It
  publishes only when the state object changes, so at most once a frame.
- *Alternative:* keep feedback inside the drag edge and mutate Three objects, as the group
  drawer does. Rejected: the ghosts are created and removed, which React does well, and a
  store lets the label and the test bridge read the same data.

### 4. Drawing: ghost meshes, the move line and the move label

- `renderer/move-feedback-mesh.tsx` subscribes to the drag store and draws, from
  `moveFeedback`:
  - one `stand-ghost:<id>` group per ghost: the stand's footprint geometry (the same base
    components as `stand-mesh.tsx`, factored out so both use them), in `STAND_COLOUR` at
    opacity 0.35 with `depthWrite` off, and `raycast` off. The picker only looks at
    `stand:` names, so ghosts are never picked (`drag.ghost`);
  - a `move-line` strip from `from` to `to`, 0.5 mm above the table, in the theme's `measure`
    colour, built like `measure-ruler`.
- `renderer/move-label.tsx` (`data-testid="move-label"`) is projected each frame with
  `placeOver` at `to`. A CSS offset raises it 24 px so it sits beside the grabbed stand rather
  than over it. The text is `formatDistance(length, units)` (`measure.format`). It follows the
  measure label's edge pattern (`attachMeasureLabel`).
- Names join the architecture's list: `stand-ghost:<id>`, `move-line`, `move-label`.

### 5. Test bridge

- `getMoveFeedback(): MoveFeedback | null` (§3) joins `window.__wargaming`. Browser tests
  assert the anchors and lengths from it and the named objects from the scene, and
  `logic/move-feedback.ts` and `straightOffset` get unit tests for the exact numbers.

### Testing by scenario

| Scenarios | Layer |
|---|---|
| `drag.straight#turned`, `#edge`, `#contact` (offsets) | unit: `core/test` (`straightOffset` + `moveGroup`) and `app/test/unit` (`reduceDrag`) |
| `drag.ghost#*`, `drag.distance#*` (what is shown) | unit: `moveFeedback`; browser: named objects and `move-label` text |
| `drag.straight#ahead`, `#back`, `#live`, `#group`, `#unit-facing`, `#stand`, `drag.move#shift-adds` | browser (pointer and Shift wiring) |

## Risks / Trade-offs

- [Rounding takes a straight move up to 0.5 mm per axis off the exact line] → Within the 1 mm
  the scenarios allow, and invisible at table scale. Commands stay integers (WS §2b).
- [Publishing the drag state re-renders the feedback component every frame of a drag] → Only
  that component and the label subscribe, and the ghost list changes only at the press.
  Ghost groups are keyed by stand ID, so a frame only moves the line.
- [Shift both adds to the selection at the press and straightens the move] → Chosen with the
  human; `drag.move#shift-adds` now drags straight ahead so it shows both.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Drag the stand: a ghost stays at its start and a label reads the distance. Hold Shift while
dragging: the stand moves only straight ahead or back. Press E first to try a turned facing.
