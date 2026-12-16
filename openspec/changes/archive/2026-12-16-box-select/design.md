# Design

## Context

Builds on `docs/architecture.md`, mainly the selection (UAF §5), the drag edge (UAF §5, §6;
MOV §2) and the DOM labels projected over the canvas (MEA §4). The parts this change touches:

- `app/src/logic/selection.ts`: `reduceSelection(selection, event)` is the only way the
  selection changes. Its events are `click`, `grabbed`, `escape` and so on, and `toggle`/`only`
  already handle units replacing stands and the other way round.
- `app/src/renderer/drag-input-edge.ts`: a left press goes to the rotate controller (handle),
  then the drag controller (stand), and a press and release on the same pixel goes to the
  click watcher. A press on empty table starts nothing today, which is `drag.empty-table`.
  `busy()` (dragging or turning) already pauses the stand keys, the game keys (undo, redo),
  the unit label and the rotate handle.
- `app/src/renderer/picker.ts`: `tableAt(point)` casts a screen point onto the table plane,
  including beyond the table's edge. Nothing projects a table point back to the screen yet.
- `app/src/renderer/selection-store-hooks.ts`: `useIsSelected` gives each stand mesh its
  highlight from `isStandSelected(selection.getSelection(), …)`.
- The camera edge pans whenever the pointer rests in the edge zone, during a drag too, and it
  runs before the drag edge every frame (WS §3).

## Goals / Non-Goals

**Goals:**
- One pure function decides both the preview and the release, so what is highlighted while
  dragging is exactly what the release selects (`select.box-preview`).
- What a box catches and selects is unit-tested in `logic/` with an injected projection. The
  renderer only projects points and draws.

**Non-Goals:**
- A Three.js mesh for the box, or any change to `GameState` or `core`.
- Hit-testing footprints: only stand centres count (`select.box-catch`).

## Decisions

### 1. `logic/box-select.ts`: the box and what it catches (`select.box`, `select.box-catch`)

- `BoxState = { kind: "idle" } | { kind: "boxing"; anchor: TablePoint; at: ScreenPoint;
  pointer: ScreenPoint; shift: boolean; alt: boolean; moved: boolean }`. `anchor` is the table
  point under the press, and `at` the press's screen point. `moved` turns true on the first
  move off `at`'s pixel, as the click watcher does, so a press and release on one pixel stays a
  click (`select.click#empty`). Shift and Alt are read at the press, like a click's.
- `reduceBox(state, event)` handles `press`, `move` (a screen point, or null outside the view,
  which keeps the last one, as for `select.box#release-outside`), `release` and `escape`. It
  returns the next state and, on a release that moved, the selection event to dispatch.
- `boxRect(corner: ScreenPoint, pointer: ScreenPoint): ScreenRect` is the min/max rectangle.
  `caughtStandIds(game, rect, project)` takes `project: (p: TablePoint) => ScreenPoint | null`
  and keeps each stand whose projected centre is inside or on the border of the rectangle
  (`<=` on both sides), in game order. `null` means "behind the camera" and is never caught.
- *Alternative:* test the box on the table, as the quad of its four corners cast onto the
  plane. Rejected: a screen corner above the horizon has no table point, which would leave the
  quad open-ended. Projecting centres works for any pitch and yaw (`select.box-catch#screen`).

### 2. A `boxed` selection event (`select.box-catch`)

- `SelectionEvent` gains `{ type: "boxed"; hits: readonly StandHit[]; shift: boolean;
  alt: boolean }`, where `hits` are the caught stands in game order with their units.
  `reduceSelection` turns them into ids: with Alt, the stand IDs, units in game order (§1's
  order is by `state.units`, each unit's `standIds`), and otherwise each holding unit once,
  in `state.units` order. Without Shift the result is `{ kind, ids }`, so an empty box clears.
  With Shift it is the current ids followed by the new ones not already there, or just the
  new ones when the kind differs (`toggle`'s rule for switching kinds).
- To get the order in §1, `caughtStandIds` walks `state.units` and their `standIds` instead
  of `state.stands`.
- *Alternative:* dispatch one `click`-like event per caught stand. Rejected: Shift+click
  toggles, and a box only adds.

### 3. The preview is a second selection in the selection store (`select.box-preview`)

- `SelectionStore` gains `preview(selection: Selection | null)` and `getShown()`, which is the
  preview while there is one and the selection otherwise. Both notify subscribers.
  `getSelection()` keeps returning the real selection, so the toolbar ("Group", "Edit unit",
  "Delete"), `turnTarget` and the test bridge's `getSelection` don't change mid-box.
- `useIsSelected` reads `getShown()`. Nothing else does.
- Each frame the box controller works out `reduceSelection(current, boxed)` for the current
  rectangle and passes it to `preview` when it differs from the last one. Release dispatches
  the same event and clears the preview; Escape only clears it.
- *Alternative:* change the real selection live and restore it on Escape. Rejected: the
  toolbar would flicker through states and every selection consumer would see interim values.
  The human chose "the selection changes only on release".

### 4. Input: a box controller next to the drag controller (`select.box`, `drag.empty-table`)

- New `renderer/box-controller.ts` (`createBoxController`), driven by `drag-input-edge.ts` like
  the rotate controller. A left press without Ctrl that hits no handle and no stand, where
  `picker.tableAt` gives a point, starts a box. The click watcher still sees the press, and
  `reduceBox` stays quiet until the pointer moves. A press with no table point (above the
  horizon) starts nothing.
- `frame()` runs after the camera edge. It projects `anchor` with the camera's current pose,
  which keeps the pressed corner pinned through edge pans (`select.box#edge-pan`), then
  recomputes the rectangle, the catch and the preview. Like the drag, moves only mark it
  stale, so it runs at most once a frame. A camera change alone also forces a recompute,
  because the anchor moves on screen.
- `busy()` of the drag edge also covers a box that has moved. That pauses Q, E, Delete,
  Backspace, undo, redo, the rotate handle and the unit label through the paths that already
  exist (`select.box-preview#paused`). The cursor stays `default` while boxing
  (`drag.cursor`): `hover()` returns `default` when a box is active.
- Escape during a box: the stand keys listen before the drag edge and skip while `busy()`, so
  `select.click`'s "Escape clears" doesn't fire, and the drag edge's Escape ends the box with
  the selection as it was (`select.box#escape`).
- `picker.ts` gains `screenAt(point: TablePoint): ScreenPoint | null` using
  `Vector3.project`. It returns null when the point is behind the camera (clip w ≤ 0).
- *Alternative:* a separate `box-input-edge.ts` with its own listeners. Rejected: the drag
  edge already decides what a left press on the canvas is for, and two edges would race on
  the same press.

### 5. Drawing: a DOM rectangle over the canvas

- `renderer/selection-box.tsx` renders `<div data-testid="selection-box">`, absolutely
  positioned over the canvas, `pointer-events: none`, with a 1 px border in
  `SELECTION_COLOUR` and the same colour at 15% opacity as fill. The box controller places
  it directly (left, top, width, height) through a ref each frame and hides it when idle or
  before the pointer moves, as the label edges do. No React re-render per frame.
- *Alternative:* a Three mesh on the table. Rejected: the box is a screen rectangle, which a
  DOM element draws crisply at any camera angle. A table mesh would be a trapezoid that has
  to be rebuilt every frame.

### 6. Test bridge

- `getSelectionBox(): { corner: ScreenPoint; pointer: ScreenPoint } | null` (CSS px relative
  to the canvas) and `getShownSelection(): Selection` join `window.__wargaming`. Browser tests
  compare the corners with the camera's projection of the scenario's table points, and read
  highlights from the `stand-selected:<id>` objects as before.

### 7. Select all and deselect all (`select.menu`, `select.all-keys`, `shell.toolbar`)

- `SelectionEvent` gains `{ type: "all"; unitIds: readonly EntityId[] }` (the game's unit IDs
  in `state.units` order), giving `{ kind: "units", ids }`. "Deselect all" dispatches the
  existing `cleared` event; nothing new is needed for Escape.
- `shell/select-menu.tsx` is a shadcn `DropdownMenu` like `game-menu.tsx`, placed after it in
  `toolbar.tsx`. Its items read `useHasSelection` and a new `useHasUnits(game)` hook for their
  disabled state, and never read the measure store. The hint is a small muted `<span>` at the
  item's end ("Ctrl+A" or "⌘A" from `isMac`, and "Esc"); shadcn's `DropdownMenuShortcut` is
  that same span, so it is vendored into `components/ui/dropdown-menu.tsx`.
- `logic/game-keys.ts`: `GameShortcut` gains `"select-all"` for the letter `a` without Shift,
  so it follows the same Cmd-or-Ctrl and character rules as undo (`history.keys`).
  `game-keys-edge.ts` already skips menus, dialogs, form controls and `busy()` (which now
  includes a box, §4), so Ctrl+A in a form field still selects its text. `measureOn` is
  checked only in the undo and redo cases, and the new case leaves it out, so select-all works
  in measure mode. The case calls an `onSelectAll` callback passed from the shell through
  `TableView`, like `onSave`.
- *Alternative:* select all through the drag edge or the stand keys. Rejected: those are
  paused in measure mode, and the human wants select-all to work there.

### 8. The camera's up direction (`camera.model`)

- `CameraPose` gains `up: Vec3`, the yaw's horizontal direction tilted towards the sky:
  `(forward.x · cos pitch, forward.y · cos pitch, sin pitch)`, which is perpendicular to the
  view. `applyPose` sets `camera.up` from it before `lookAt`. Three's default up `(0, 1, 0)`
  is parallel to the view at pitch 0°, so `lookAt` dropped the yaw there; for any other pitch
  the new up gives the same view as before.

### Testing by scenario

| Scenarios | Layer |
|---|---|
| `select.box-catch#units`, `#regiment`, `#alt`, `#empty`, `#shift`, `#shift-kind` (order and kinds) | unit: `reduceSelection` with `boxed`, and `caughtStandIds` with a fake projection; browser: one end-to-end per scenario |
| `select.box-catch#screen` | unit: `caughtStandIds` with a top-down projection turned by yaw 45°; browser |
| `select.box#*`, `select.box-preview#*`, `drag.empty-table#noop`, `select.click#empty-drag`, `drag.cursor#states` | browser (pointer, keys, edge pan, DOM box) |
| `select.highlight#*` | browser, unchanged |
| `select.menu#*`, `select.all-keys#*`, `shell.toolbar#measure-controls` | unit: `gameShortcut` and `reduceSelection` with `all`; browser: menu, keys and toolbar order |

`reduceBox` gets unit tests for click-vs-box, Escape and moves outside the view.

## Risks / Trade-offs

- [Projecting every stand each frame of a box] → At most a few hundred stands, each one
  `Vector3.project`, and only while a box is dragged. Measure if it ever shows in a profile.
- [Stands seen through a raised camera near the horizon catch at their centre on the table
  plane, not at their top] → A 3 mm base makes the difference under a pixel at any pitch
  the camera allows.
- [`select.click#empty-drag` now needs Shift to keep the selection] → Chosen with the human:
  a box with nothing in it clears, as a click on empty table does.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Add a few units ("Add unit"), then left-drag on empty table around some of them: they are
highlighted as the box grows and selected on release. Hold Shift to add to the selection, or
Alt to select single stands. Push the pointer against a screen edge while dragging to grow
the box past the view. Press Ctrl+A (Cmd+A on macOS), or use the "Select" menu, to select every
unit; Escape or "Deselect all" clears.
