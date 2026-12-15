# Architecture

How the product is built **today**. Behaviour is in `openspec/specs/`; this file covers the
technical side: packages, patterns, the main modules and how they're tested. Each section links
to the archived `design.md` that made the decision, with the alternatives it rejected.

Kept current by the archive step: every archive PR updates this file with what its change
added or replaced (`docs/factory/conventions.md`). A change's own `design.md` describes only
what that change adds. Read this file first, then the design.

Decisions from: [walking skeleton] (WS), [stands on the table] (SOT). The factory itself is
in [add-software-factory] and `docs/factory/conventions.md`.

[walking skeleton]: ../openspec/changes/archive/2026-12-15-table-walking-skeleton/design.md
[stands on the table]: ../openspec/changes/archive/2026-12-15-stands-on-the-table/design.md
[add-software-factory]: ../openspec/changes/archive/2026-12-14-add-software-factory/design.md

## Packages

```
packages/core     pure TS, zod, nanoid           game state, commands, geometry, JSON codec, store
packages/app      vite, react, three, r3f,       src/logic/     pure view logic
                  tailwind, shadcn, zod          src/renderer/  3D scene and input edges
                                                 src/shell/     page, toolbar, menus, wiring
packages/server   hono, @hono/node-server, zod   serves app/dist and /api
packages/factory  the `yarn factory` CLI          gates (protected path)
```

- `app → core` and `server → core`. `server` serves `packages/app/dist` as files and never
  imports `app`. `src/renderer/` never imports `src/shell/`. (WS §1)
- `core` has `"lib": ["es2024"]` and no DOM or Node types, and it may only import `zod` and
  `nanoid` (`noUndeclaredDependencies`). This keeps it reusable by an AI, a network host and
  headless tests. (WS §1)
- No barrels and no library builds. Packages export `"./*": "./src/*"` and are imported as
  `@wargaming/core/model/footprint.ts`. Node and Vite run TypeScript directly. (WS §1)

## Patterns every change follows

- **Pure functions over plain data.** Decisions return new data: `applyCommand`, `stepCamera`,
  `reduceDrag`, `reduceRotate`, `reduceSelection`. (WS §2c)
- **Thin edges.** Anything touching the DOM, Three, the render loop or storage is an
  `attach…`/`create…` factory function. It keeps state in a closure, calls the pure functions
  and returns `{ update(dt), dispose() }` or a store. Mutation happens only there and on Three
  objects. (WS §2c)
- **No classes** except `extends Error` (Grit plugin `no-classes.grit`). (WS §2c)
- **Zod is the source of truth** for every persisted or sent shape. Types are `z.infer`.
  Objects are `z.strictObject`, and variants are discriminated unions on a tag (`shape`,
  `type`) with exhaustive switches. (WS §2, §2a)
- **All JSON goes through `core/src/codec.ts`** (`encodeJson`, `decodeJson`, which never
  throws), including `localStorage` and HTTP bodies. Lint bans `JSON` and `.json()` everywhere
  else. (WS §2, §8)
- **View state is not game state.** Camera, selection, drag and turn previews and the theme
  live in app stores and never enter `GameState`. (WS §2a)

## Core (`packages/core`)

- **State and commands.** `model/game-state.ts` (`GameStateSchema`: `table`, `stands`),
  `model/base.ts` (rect, round and oval bases), `model/ids.ts` (21-char nanoid). One module per
  command in `commands/` (`stand-move`, `stand-rotate`, `stand-add`, `stands-move`,
  `stands-remove`), each exporting its args schema and `apply`. `apply-command.ts` dispatches
  with an exhaustive switch. Commands carry intent only; new IDs and random results travel in
  `args`, never generated inside `apply`. (WS §2, §2b; SOT §1)
- **Store.** `game-store.ts` (`getState`, `dispatch`, `subscribe`) is the single funnel where
  the command log, undo and networking will attach. The app wraps it in `shell/app-store.ts`
  (adds `onApplied` and the test-only `replace`). (WS §2)
- **Determinism, so peers in any browser compute identical states.** Integers only (mm, tenths
  of a degree). `roundMm` is `Math.round` with `-0` turned into 0. Canonical encoding comes from
  Zod key order. `core/src/**` bans `Date`, `crypto`, `Math.random` and non-IEEE-exact `Math`
  functions (`core-determinism.grit`). (WS §2b)
- **Trigonometry.** `model/trig.ts` (`sinF`, `cosF`) is a 3,600-entry table of `Math.sin` and
  `Math.cos` rounded to 9 decimals, with a proven 10⁻¹³ margin from rounding midpoints. It is
  the only file the determinism plugin skips. (SOT §2)
- **Geometry.** (SOT §3, §4)
  - `model/footprint.ts`: a stand's base turned to its facing: `polygon`, `circle` or
    `ellipse`.
  - `model/clamp.ts`: `baseHalfExtents`, `onTableLimits`, `clampStandPosition`.
  - `model/overlap.ts`: GJK boolean test on footprints shrunk by 0.05 mm, with a
    bounding-circle broad phase.
  - `model/placement.ts`: `moveGroup` and `rotateStand` step back from a taken end to the
    closest free one, and `findFreeSpot` searches a 5 mm grid. Commands and previews both call
    these, so a preview always equals the command's result.

## App (`packages/app`)

- **Stack.** Vite 8, React 19, React Three Fiber 9 on Three r187 (no drei), Tailwind 4, and
  shadcn/ui vendored in `src/components/ui/` (`button`, `dropdown-menu`, `dialog`,
  `radio-group`, `input`, `label`, `sonner`). (WS §3, §4; SOT §7)
- **`src/logic/` is pure by lint.** It can't use DOM globals or import React or Three. It holds
  `camera.ts`, `camera-input.ts`, `drag.ts`, `rotate.ts`, `selection.ts`, `turn-keys.ts`,
  `delete-selected.ts`, `custom-stand.ts` and `theme.ts`. (WS §7; SOT §5)
- **R3F is a thin layer.** (WS §3)
  - Input comes from DOM events on the canvas, hit-tested with our own `Raycaster` against
    named objects. R3F pointer events are off.
  - One `useFrame` calls each edge's `update(dt)`, and per-frame work mutates Three objects
    directly.
  - Each stand component subscribes only to its own stand and its selection flag.
- **Edges** (`src/renderer/`), attached in `table-view.tsx`:
  - `camera-input-edge.ts` handles pan keys by `event.code`, edge pan, orbit and zoom to the
    cursor.
  - `drag-input-edge.ts` moves stands and the selection group, and hit-tests the rotate handle
    via `rotate-controller.ts`.
  - `stand-keys-edge.ts` handles Q/E, Delete/Backspace and Escape.
  - Key handlers skip events that belong to menus, dialogs or form controls
    (`key-owners.ts`). (WS §3; SOT §5)
- **Stores.** Each store sits next to the game store: `camera-store.ts`, and
  `selection-store.ts`, which prunes stands that leave the game. (SOT §5)
- **Mapping and names.** Core `(x, y)` maps to Three `(x, 0, −y)`, and facing to
  `rotation.y = −facing·π/1800`. Objects are named for tests: `table`, `stand:<id>`,
  `stand-front:<id>`, `stand-selected:<id>`, `rotate-handle`. (WS §3; SOT §6)
- **Shell** (`src/shell/`):
  - `app.tsx` probes WebGL 2 and renders either the message page or the toolbar and view.
  - `toolbar.tsx`, `add-stand-menu.tsx` (presets in `base-presets.ts`),
    `custom-stand-dialog.tsx` and `theme-menu.tsx` build the toolbar.
  - The theme is saved in `localStorage["wargaming.theme"]`, and an inline script in
    `index.html` applies it before first paint. (WS §4; SOT §7, §7a)
- **Test bridge.** `window.__wargaming` (`shell/test-bridge.ts`) is in every build and exposes
  `getState`, `setGame`, `getCamera`, `setCamera`, `getSelection`, `commandCount` and
  `lastCommandType`. (WS §4; SOT §8)

## Server (`packages/server`)

Hono on Node. `createApp({ staticDir })` serves the SPA with a fallback and `/api/health`.
`config.ts` is the only reader of `process.env`. JSON goes through `jsonResponse` and the
codec. One Docker image (`node:24-slim`, two stages) runs `packages/server/src/main.ts`, deployed
to the homelab. (WS §5, §6)

## Testing

| Layer | Proves | Where |
|---|---|---|
| Unit (vitest, Node) | nearly every scenario: core, and all of `app/src/logic/` | `core/test`, `app/test/unit` |
| Browser integration (vitest browser mode, Chromium) | wiring only a browser shows: edges, rendering, cursors, toolbar, theme | `app/test/browser` |
| Engine smoke (Chromium, Firefox, WebKit) | `shell.browsers#engines`, the trig margin in each engine | `app/test/browser/engines.test.tsx` |
| Server and e2e (Node + Playwright) | the server, and the production build at 1280 × 800 | `server/test`, `server/test/e2e` |

- The lowest layer that can observe a scenario proves it. Time is injected (`update(dt)`), so
  timed scenarios step frames and never sleep. Assertions read state and named Three objects,
  never pixels. (WS §3, §7)
- Coverage gate: 95% lines and functions, 90% branches over `core/src` and `app/src/logic`.
  (WS §7)

## Run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
yarn start                                      # production build at http://localhost:8080
```
