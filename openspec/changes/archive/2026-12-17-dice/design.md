# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Determinism**, **Store**,
**History**, **Game files** and the app's **Edges**, **Stores** and **Shell**. What this change
touches:

- Commands already carry random results in `args` ("new IDs, names and random results travel
  in `args`, never generated inside `apply`"). Dice are the first command that needs one.
- `shell/app-store.ts`'s `onApplied` fires only for dispatched commands, not for undo, redo or
  load. That gives the line between a roll that tumbles and dice that just appear at rest.
- `logic/camera.ts` has `frameTable` (a binary search for the distance at which the table's
  corners fit the view) and `clampFocus` (`camera.pan-bounds`).
- `App` already takes injected I/O (`files`) so browser tests can pass fakes. The random
  source follows the same route.

Prior art: `dsaltares/tow-dice` (private) has the same four dice, a face layout and face art.
It reads results from a Rapier physics simulation (its ADR 0001), and this change does not:
here the result is drawn first.

## Goals / Non-Goals

**Goals:**
- A roll is a command whose result is in its args. Applying it, replaying it, undoing it,
  loading it and (later) receiving it from the server all give the same game state.
- The tumble is a pure function of `(command, roll, time)`, so every viewer of a command sees
  the same animation, and tests step it with `update(dt)`.
- A die is data (faces, labels, values), so packs can add dice later without new code paths.
- Old saves and autosaves keep loading.

**Non-Goals:**
- Physics, collisions between dice, sound.
- Bit-identical tumbles across browser engines. The resting pose is exact. The tumble in
  between uses `Math.sin` and friends in `app`, where sub-micron engine differences don't
  matter.
- Pack-selected dice.

## Decisions

### 1. Dice are data in `core/src/model/dice.ts` (`dice.kinds`, `dice.roll-shape`)

- `DieKindSchema = z.enum(["d6", "d3", "artillery", "scatter"])` and a `DICE` record per kind:
  `name` (`D6`, `D3`, `Artillery`, `Scatter`), `labels` (six strings, face 1 first) and
  `value(face)` (D6: the face; D3: `Math.ceil(face / 2)`; others none).
- `DieSchema` is a discriminated union on `kind`: `{ kind: "scatter", face, heading }` and
  `{ kind: "d6" | "d3" | "artillery", face }`, both `z.strictObject`, so a stray `heading` fails
  at `…heading` through the codec's unknown-key path, as `state.model#extra-field` does.
- `RollSchema = z.strictObject({ dice: z.array(DieSchema).min(1).max(50), target:
  z.int().min(2).max(6).nullable(), reroll: RerollSchema.nullable() })`, with a refine that
  `indices` ascend, are distinct and point at D6s.
- `rerollIndices(roll, which)`: the positions of the D6s below (`failed`) or at least
  (`successes`) the target. `dice.reroll`'s `apply`, the app's draw and the panel's enabled
  state all use it, so they can't disagree.
- *Alternatives:* separate value types per die, as in tow-dice (`ArtilleryValue = 2 | … |
  'misfire'`). Rejected: one integer `face` per die keeps the state integer-only
  (`state.integers`) and the same across kinds. Labels and values come from the table. A
  polymorphic "die value" can come back if a pack ever needs a die that isn't a cube.

### 2. `rolls` joins the game state, and missing reads as empty (`dice.state`, `state.model`)

- `GameStateSchema` gains `rolls: z.array(RollSchema).default([])` after `units`. Zod applies
  the default only when the key is missing, so pre-dice text decodes to `rolls: []`, and
  canonical encoding always writes it. `GameFileSchema` stays at `version: 1`: the change is
  additive, and old files are a strict subset.
- `newGame()` returns `rolls: []`. Existing tests that compare exact text
  (`state.model#example`, `state.remove-stands#all`, `file.format#example`,
  `autosave.storage#format`) get the new text. That is what the MODIFIED requirements say.
- Rolls stay after the units, stands and table they don't touch, and `states` sharing
  (`UR §1`) keeps the cost of a long log to one array copy per roll.
- *Alternatives:* deriving the log from the history's commands (rejected: `apply` for a
  reroll needs the previous roll, and `GameState` is meant to describe the whole game); a file
  `version: 2` with a migration (rejected: nothing to migrate but a missing empty list); a
  separate "dice log" outside the game state (rejected: replays and online play would need a
  second channel).

### 3. Two commands, results in args (`dice.commands`, `dice.roll`, `dice.reroll`)

- `commands/dice-roll.ts` and `commands/dice-reroll.ts`, each exporting its args schema and
  `apply`, wired into `apply-command.ts`'s exhaustive switch. New error codes: `no-roll`,
  `no-target`, `nothing-to-reroll` and `reroll-mismatch`.
- `seed` (`z.int().min(0).max(4294967295)`) is in both commands' args but not in the state.
  Only the tumble reads it (§6), and it reaches the tumble through `onApplied`'s command.
- `dice.reroll` carries `which`, not indices: the command states the intent ("reroll the
  failures"), and `apply` works out which dice from the state. A stale or forged command can't
  reroll dice it shouldn't, and the face count is checked (`reroll-mismatch`).
- *Alternatives:* the whole new roll in a reroll's args (rejected: `apply` couldn't check it
  against the rules); indices in args (rejected, as above).

### 4. Fair drawing in `app/src/logic/dice-draw.ts` (`dice.draw`)

- `drawRoll(dice: DieKind[], target, next: () => number)` and `drawReroll(roll, which, next)`
  return command args. `next` yields unsigned 32-bit integers. Faces use rejection above
  4294967292 (the largest multiple of 6), headings above 4294965600 (of 3600), so there is no
  modulo bias. The draw order is fixed by `dice.draw`, so tests pin results with a fake `next`.
- The real source is `shell/random.ts`: `cryptoRandom()` fills a `Uint32Array(64)` with
  `crypto.getRandomValues` and hands it out one value at a time. `App` takes an optional
  `random?: () => number`, defaulting to it, and passes it to the panel. `core` keeps its
  `crypto` ban. Online play will move drawing to the server, and the commands don't change.
- *Alternatives:* `Math.random` (rejected: not cryptographic, and the lint bans it in `core`
  anyway); a seeded PRNG stored in the game (rejected: anyone with the file could predict the
  next roll).

### 5. Panel, controls, summary and log (`dice.panel`, `dice.controls`, `dice.result`, `dice.rerolls`, `dice.log`, `dice.summary`, `shell.toolbar`)

- `logic/dice-summary.ts`: `rollSummary(roll)` and `logLine(roll, n)` build the exact strings
  of `dice.summary` and `dice.log`. `faceCounts(roll)` gives the `1s`… rows. They are pure and
  unit-tested.
- `logic/dice-controls.ts`: `reduceControls(state, action)` for the counts (0–50 each, sum
  ≤ 50) and target, `controlsDice(state)` (D6, D3, Artillery, Scatter order) and `canRoll`.
- `renderer/dice-store.ts`: view state `{ open, controls }` next to the other stores. It lives
  as long as the page, so closing the panel keeps the counts. It is not persisted.
- `shell/dice-panel.tsx`: an `<aside aria-label="Dice">`, 320 px wide, in a flex row with the
  view under the toolbar. R3F's resize observer makes the canvas follow. It uses the vendored
  shadcn `button`, `label` and `radio-group` (Target), with − / + buttons named "Fewer D6",
  "More D6" and so on. The latest roll, rerolls and log read `useGameState` through a selector
  on `rolls`, so they follow undo, redo, load and new game for free.
- The toolbar's "Dice" button is an `aria-pressed` toggle after "Range". It is not disabled in
  measure mode.
- *Alternatives:* a floating window (rejected by the human: a toggle side panel); keeping
  controls in React state (rejected: closing the panel would reset them).

### 6. The tray, resting poses and the tumble (`dice.tray`, `dice.tray-failed`, `dice.tumble`)

- `logic/dice-tray.ts`: `trayRect(table)` (300 × 200 mm, centre `(0, −depth/2 − 130)`),
  `cellCentre(table, i)` and `restPose(table, i, die)` → `{ position, rotation }` in core
  coordinates (mm, quaternion as plain data). The rest rotation turns the die so `face`'s
  normal points up, then yaws it: for a Scatter die so the face's arrow points along `heading`,
  and for the others by a fixed jitter of `((i × 7) mod 31 − 15)°` so the dice don't look
  gridded. Position jitter is ±2 mm from a hash of `i`. Cells are 28 mm apart for 16 mm dice,
  so even two dice turned 45° can't touch (2 × (8√2 + 2) = 26.6 mm < 28 mm).
- The face layout is tow-dice's `CUBE_SLOTS`: a right-handed D6 (opposite faces sum to 7), with
  each face's `normal` and `up` (for the arrow and the label direction) in die space. It is
  ported into `logic/dice-faces.ts` with its tests.
- `logic/dice-tumble.ts`: `tumblePose(seed, i, rest, ms)`. A splitmix32 stream seeded by
  `seed ^ (i × 0x9e3779b9)` picks a start (above the tray's south rim, 60–90 mm up, with x
  spread), a spin axis and 2–4 whole turns. The position eases out (cubic) from start to rest,
  and the height follows two decaying bounces that reach 0 at 1200 ms. The rotation is
  `rest × axisAngle(axis, turns × 2π × (1 − ease(t)))`, so at `t = 1` it equals `rest`
  exactly. From 1200 ms on, the pose is `rest`. It is pure, so `dice.tumble#same` is a unit
  test, and logic quaternions are small local helpers (logic can't import Three).
- `renderer/dice-animation-edge.ts` (`attachDiceAnimation`): on `onApplied` of a `dice.roll`
  it starts a clock for every die, and on a `dice.reroll` only for the rerolled indices. On
  any other store notification (undo, redo, load, `replace`) it drops every clock, so dice
  snap to rest. `update(dt)` advances the clocks, and the dice meshes read poses from it.
  Reduced motion is read through an injected `prefersReducedMotion()` (from `matchMedia`), so
  browser tests can set it.
- `renderer/dice-tray-mesh.tsx` (`dice-tray`: a felt floor and a 10 mm rim) and
  `renderer/die-mesh.tsx` (`die:<i>`: a rounded box with one `CanvasTexture` per kind, faces
  drawn once at load). D6 faces show pips, D3 and Artillery faces numerals or "Misfire", and
  Scatter faces arrows or "Hit!" with a small arrow, in the theme's colours. A D6 below the
  target gets `material.opacity = 0.4` with `transparent`. Dice are never picked: the picker
  only tests stands and the rotate handle.
- *Alternatives:* physics with a remapped result (rejected: see tow-dice ADR 0001's own
  analysis, and it isn't deterministic across engines); pre-baked animation clips per face
  (rejected: no variety, and asset weight); textures from pre-rendered PNG atlases as in
  tow-dice (rejected for now: a build step and binary files; canvas-drawn faces are enough for
  placeholders).

### 7. The camera reaches the tray (`camera.pan-bounds`, `dice.look`)

- `clampFocus` takes its south limit from `trayRect(table)`'s far edge: y ∈
  [−depth/2 − 230, depth/2].
- `frameTable` generalises to `frameRect(rect, viewport, fov)` (corners of any rectangle, focus
  at its centre). `initialCamera` calls it with the table, and `lookAtTray(table, viewport)`
  with the tray. "Look at dice" sets the camera store to that pose. It is a camera jump like
  "Reset view", not an animation.

### 8. Test bridge

`window.__wargaming` gains `getDicePoses()` (each `die:<i>`'s position and rotation in core
coordinates, and its opacity) and `getDiceControls()`. Rolls are read with the existing
`getState`. There is deliberately no way to set the random source through the bridge, which is
in every build: tests inject `random` through `App`'s props.

### 9. Where scenarios are proved

| Scenarios | Layer |
|---|---|
| `dice.kinds`, `dice.roll-shape`, `dice.state`, `dice.commands`, `dice.roll`, `dice.reroll`, `state.*` text | core unit |
| `dice.draw`, `dice.summary`, `dice.tumble#lands`, `#same`, `dice.tray#rest`, `#scatter`, `camera.pan-bounds#tray` | app logic unit |
| `dice.panel`, `dice.controls`, `dice.result`, `dice.rerolls`, `dice.log`, `dice.tray#place`, `dice.tray-failed`, `dice.tumble#reroll`, `#undo`, `#reduced-motion`, `#interrupted`, `dice.look`, `shell.toolbar` | browser integration |
| `dice.state#legacy-file`, `file.format#example` | core unit (game file) |

## Risks / Trade-offs

- **Undo can be used to roll again.** Rolls are undoable by the human's choice. It is a solo
  sandbox. Online play will decide whether undo skips rolls or needs consent.
- **The roll log grows with the game.** 50 dice per roll at ~30 bytes each is 1.5 kB per roll,
  so a thousand-roll game adds ~1.5 MB to the autosave, within `localStorage`'s 5 MB. The
  existing "storage is full" message covers the rest.
- **Up to 50 meshes animate at once.** They are shared geometry and three materials, and the
  per-frame work is 50 pose evaluations. No instancing until it shows up in a profile.
- **The tumble isn't physical.** Dice pass through each other mid-air. It reads as a throw
  because they spread from the rim and land in separate cells.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Open "Dice", set 10 D6 at 4+, and press "Roll". Click "Look at dice" to see them land, then
try "Reroll failed" and undo it.

## What this adds to `docs/architecture.md`

- **Core:** `model/dice.ts` (kinds, faces, `RollSchema`, `rerollIndices`), the `dice.roll` and
  `dice.reroll` commands, and `rolls` in `GameStateSchema`, defaulting to empty on decode.
- **App logic:** `dice-draw.ts`, `dice-summary.ts`, `dice-controls.ts`, `dice-faces.ts`,
  `dice-tray.ts` and `dice-tumble.ts`. `camera.ts` gains `frameRect` and `lookAtTray`, and
  `clampFocus`'s south limit reaches the tray.
- **Renderer:** `dice-store.ts`, `dice-animation-edge.ts`, `dice-tray-mesh.tsx` and
  `die-mesh.tsx`. Names `dice-tray` and `die:<i>`.
- **Shell:** `dice-panel.tsx`, `random.ts` and the injected `random` prop. "Dice" is in the
  toolbar after "Range".
- **Test bridge:** `getDicePoses` and `getDiceControls`.
