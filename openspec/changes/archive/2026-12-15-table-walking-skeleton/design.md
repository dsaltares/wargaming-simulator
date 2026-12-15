# Design

## Context

The repository holds only the factory (`packages/factory`). Constraints this design works
within:

- Node 24 runs TypeScript by type stripping: no enums, namespaces or parameter properties, and
  relative imports carry their `.ts`/`.tsx` extension (Biome `useImportExtensions`).
- Biome is strict: kebab-case file names, no barrel files or `export *`, no `process.env`, no
  `console`, a 60-line function limit outside tests.
- The factory reads jest-compatible JSON test reports from `reports/tests/`. A scenario counts as
  proved only if `yarn test` runs its test.
- `.github/` is a protected path: a human merges any change to CI.

A spike (vitest 5.1.2 browser mode, `@vitest/browser-playwright`, Chromium headless shell 160)
showed that headless Chromium gets WebGL 2 through SwiftShader with no GPU, that a React Three
Fiber scene mounts and receives real pointer events from `userEvent`, and that the JSON reporter
writes the jest-compatible format.

## Goals / Non-Goals

**Goals:**
- Fix the stack, the package layout and the dependency direction every later change follows.
- Fix the core pattern: a pure game state that changes only through serializable commands.
- Fix how 3D behaviour is tested, so every scenario in this change has a deterministic test.

**Non-Goals:**
- No game-system abstraction, unit model, command log or persistence beyond the theme. The
  command shape is kept serializable so the later log can be added without changing it.
- No visual polish or screenshot testing.

## Decisions

### 1. Packages and dependency direction

```
packages/core     pure TS, zod, nanoid           game state, commands, schemas, JSON codec, store
packages/app      vite, react, three, r3f,       src/logic/: pure view logic (camera, drag, theme)
                  tailwind, shadcn, zod          src/renderer/: 3D scene and input edges
                                                 src/shell/: page, toolbar, theme, wiring
packages/server   hono, @hono/node-server, zod   serves app/dist and /api
```

`app → core` and `server → core` (the JSON codec and schemas). `server` never imports `app`;
it serves `packages/app/dist` as files. Workspace names are `@wargaming/<name>`.

Why three packages and not one or four:
- **`core` is its own package to keep it pure.** Its `tsconfig.json` has `"lib": ["es2024"]`
  and `"types": []`, so DOM and Node globals don't typecheck there, and its `package.json`
  declares only `zod` and `nanoid`, so lint (`noUndeclaredDependencies`) rejects importing
  React, Three or anything else. The AI, the network host and headless tests can then reuse it
  anywhere. Core's tests have their own `test/tsconfig.json` that adds Node types.
- **`server` is its own package** because it's Node-only: Node types, Node tests, and a Docker
  image that ships only `server`, `core` and their production dependencies.
- **The renderer lives inside `app`** (`src/renderer/`) because nothing else will import it, so
  a package boundary would only add a `package.json`, `tsconfig` and vitest config. By
  convention, `src/renderer/` does not import from `src/shell/`.

Packages have no `index.ts` (Biome forbids barrels). Each package exports source subpaths:
`"exports": { "./*": "./src/*" }`, imported as `@wargaming/core/commands.ts`. There is no build
step for libraries: Vite compiles `core` as part of `app`, and Node runs `server` and `core`
directly.

Biome's `noUndeclaredDependencies` is turned on so that a package only imports what its
`package.json` declares, which enforces the arrows above.

*Alternatives:* one package with folders (rejected: core's purity would rest on lint rules
alone, and one `tsconfig` would mix DOM and Node types); four packages with a separate
`renderer` (rejected: it has a single consumer, so the extra package buys nothing); Nx or Turborepo (rejected: Yarn workspaces are enough with no library builds).

### 1a. Operating systems, browsers and input (`shell.browsers`, `camera.wheel-units`, `camera.key-layout`)

- **Browsers:** the latest two versions of Chrome, Edge, Firefox and Safari, on Windows, macOS
  and Linux. Vite's default production target covers them. WebGL 2 is the 3D baseline, and
  Safari has supported it since 15.
- **Tests run on Linux only** (the user's choice: no Windows or macOS CI runners), and
  **speed comes first**. Every browser test (integration and e2e) runs in Chromium only.
  Firefox and WebKit (WebKit stands in for Safari) run a single smoke file,
  `app/test/browser/engines.test.tsx`, which proves `shell.browsers#engines`. It runs in
  vitest browser mode against the dev build, not the production server, so each extra engine
  costs seconds. The vitest config has a project `browser` (instance `chromium`, all browser
  tests except `engines.test.tsx`) and a project `engines` (instances `chromium`, `firefox`,
  `webkit`, only that file).
  A spike on macOS confirmed that headless Firefox 162 and WebKit 27.2 get WebGL 2, mount R3F and
  deliver real pointer events.
- **Keys:** the pan keys use `KeyboardEvent.code` (`KeyW`, `KeyA`, `KeyS`, `KeyD`), so they
  sit in the same physical place on every layout. Arrows and `Home` use `KeyboardEvent.key`.
  Compact Mac keyboards send `Home` for Fn+←, so no extra shortcut is needed; the Reset view
  button covers the rest.
- **Mouse:** right-drag, or Ctrl+left-drag on every OS, orbits. `contextmenu` is always
  prevented on the canvas, because macOS fires it on Ctrl+click. Wheel deltas are converted to
  pixels (`deltaMode` 1 is ×40, `deltaMode` 2 is ×view height). Because zoom is
  `1.15^(Σd/100)`, which is multiplicative, smooth and notched wheels behave the same.
- **Developing on any OS:** `yarn dev`, `yarn test`, `yarn start` and `yarn build` work on
  Windows, macOS and Linux. Scripts are Node or Yarn commands only (no `VAR=x cmd`, `rm -rf`,
  `&&` chains inside `package.json` scripts; use small `.ts` scripts run with `node` where
  needed). Paths go through `node:path`. A `.gitattributes` with `* text=auto eol=lf` keeps
  Biome's formatting stable on Windows checkouts. This is not tested in CI, by choice.

### 2. Core: state, commands, store (`state.*`)

- Zod 4 schemas are the source of truth (see **Data model** below). TypeScript types are
  `z.infer` of them and are never written by hand.
- Each command type has one module (`commands/stand-move.ts`) exporting its schema and its
  `apply(state, args)` function. `apply-command.ts` dispatches on `type` with an exhaustive
  `switch` (Biome `useExhaustiveSwitchCases`), so adding a type to `CommandSchema` without
  handling it fails typecheck and lint.
- `applyCommand(state, command): CommandResult` is pure and returns new objects through
  structural sharing. Error codes are `stand-not-found` and `invalid-position`. `stand.move`
  checks `args.to` with `PointSchema` before using it, so a non-finite position built in code
  (not decoded from JSON) still fails with `invalid-position`.
- **All JSON goes through Zod.** `codec.ts` is the only module that touches `JSON`:
  `encodeJson(schema, value): string` validates with `schema.parse` before stringifying (a
  failure is a programming error, so it throws), and `decodeJson(schema, text)` returns
  `{ ok: true, value } | { ok: false, error: { code: "invalid-json" | "invalid-shape", message,
  issues } }` and never throws (`state.decode`). Saving and loading, network messages, API
  bodies and `localStorage` values all use these two functions. Lint enforces this (§8).
- `clampStandPosition(table, stand, point)` is the one clamping function. The command uses it,
  and so does the drag preview (`drag.clamp`), so the preview always equals the result.
- `createNewGame({ newId })` builds the default game. `newId` defaults to `nanoid()` (21
  characters, URL-safe alphabet, works in Node and browsers); tests pass a fixed generator. The
  game's commands never generate IDs inside `apply`, so applying stays deterministic.
- `createGameStore(initial)` exposes `getState()`, `dispatch(command)` (returns the result, and
  notifies subscribers only on `ok`) and `subscribe(listener)`. This is the single choke point
  where the command log, undo and networking will attach later. React reads it through
  `useSyncExternalStore`.

*Alternatives:* Zustand or Redux Toolkit (rejected: a 30-line store suffices, and we want to own
the command funnel); Immer (not needed yet, since the state is small). For validation, Valibot
or ArkType (rejected: Zod is the most widely known, and Zod 4's `z.toJSONSchema` will give the
data-pack format a published JSON Schema); hand-written type guards (rejected: they drift from
the types).

### 2a. Data model: Zod implementation of the specified shapes

The shapes themselves are specified as requirements, each with an exact JSON example:
`state.model`, `state.ids`, `state.command-model`, `state.decode`, `theme.storage` and
`server.health`. Those requirements are the contract, and they stay in the living specs after
archive. This section only says how code implements them. Every schema carries the
`// req:` comment of the requirement it implements, and changing a shape means changing that
requirement first.

Game schemas live in `packages/core/src/model/`, and these are the schemas the code uses
verbatim.

```ts
// ids.ts
// req: state.ids
export const EntityIdSchema = z.string().regex(/^[A-Za-z0-9_-]{21}$/);

// geometry.ts: millimetres, origin at table centre, x east, y north
const Mm = z.number().int(); // whole millimetres (state.integers)
export const PointSchema = z.strictObject({ x: Mm, y: Mm });
export const SizeSchema = z.strictObject({ width: Mm.positive(), depth: Mm.positive() });

// base.ts: one variant per base shape; round and oval are added later as new variants
export const RectBaseSchema = z.strictObject({
  shape: z.literal("rect"),
  width: Mm.positive(), // along the stand's left-right axis
  depth: Mm.positive(), // along its facing
});
export const BaseSchema = z.discriminatedUnion("shape", [RectBaseSchema]);
export const FacingSchema = z.number().int().min(0).max(3599); // tenths of a degree, 0 north, 900 east

// game-state.ts
// req: state.model
export const StandSchema = z.strictObject({
  id: EntityIdSchema,
  base: BaseSchema,
  position: PointSchema, // centre of the base
  facing: FacingSchema,
});
export const TableSchema = SizeSchema; // width along x, depth along y
export const GameStateSchema = z.strictObject({
  table: TableSchema,
  stands: z.array(StandSchema),
});
export type GameState = z.infer<typeof GameStateSchema>;

// commands/stand-move.ts
// req: state.command-model
export const StandMoveSchema = z.strictObject({
  type: z.literal("stand.move"),
  args: z.strictObject({ standId: EntityIdSchema, to: PointSchema }),
});

// commands/command.ts: one entry per command type
export const CommandSchema = z.discriminatedUnion("type", [StandMoveSchema]);
export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command["type"];
export type CommandArgs<T extends CommandType> = Extract<Command, { type: T }>["args"];

// apply-command.ts
export type CommandErrorCode = "stand-not-found" | "invalid-position";
export type CommandResult =
  | { ok: true; state: GameState }
  | { ok: false; error: { code: CommandErrorCode; message: string } };

// codec.ts
// req: state.decode
export type DecodeResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: "invalid-json" | "invalid-shape"; message: string; path: string } };
// `path` is the first issue's path joined with "." (for example "args.to.x"; "" for the root).
```

Outside `core`:

```ts
// packages/app/src/theme/theme-choice.ts
// req: theme.storage
export const THEME_STORAGE_KEY = "wargaming.theme";
export const ThemeChoiceSchema = z.enum(["light", "dark", "system"]);

// packages/server/src/api-schemas.ts
// req: server.health
export const HealthSchema = z.strictObject({ status: z.literal("ok") });
export const ApiErrorSchema = z.strictObject({ error: z.literal("not-found") });
```

Conventions every later change follows:

- **Objects are strict.** Unknown fields are rejected (`z.strictObject`), so a typo in a saved
  game or network message is an error, not silently dropped data.
- **Command names are `<entity>.<verb>`** (`stand.move`, later `unit.wheel`, `marker.place`).
  `args` holds everything the command needs. A command never carries derived values (the
  clamped position, for example), only the player's intent.
- **Variants are tagged.** Anything that comes in kinds is a `z.discriminatedUnion` on a
  literal tag (`shape` for bases, `type` for commands, and later `kind` for formations), even
  when only one variant exists yet. A new kind is then an additive change, and code switching
  on the tag must handle it (`useExhaustiveSwitchCases`). Clamping and rendering switch on
  `base.shape` today.
- **Units come later, additively.** Stands stand for individual models or elements. The
  "Units and formations" change will add a top-level `units` list whose units reference stands
  by ID and carry a tagged `formation`. Whether a stand may exist outside a unit is decided
  there.
- **References are by ID.** Entities refer to each other with `EntityIdSchema` values, never by
  array index or name. Lists are arrays in state order; lookups go by ID.
- **No envelope yet.** The command log (the "Next" roadmap item) will wrap a command as
  `{ id, seq, issuer, at, command }` without changing `CommandSchema`.
- **Renderer view state is not game state.** Camera parameters, the drag preview and the theme
  have their own small schemas where they are persisted or sent (`ThemeChoiceSchema`), and
  never enter `GameState`. The camera is never persisted or sent, so it has no schema; its
  parameters are defined in `camera.model`.

### 2b. Ready for online play (`state.integers`, `state.canonical`)

Networked play (a later change) will be host-authoritative. Clients send commands, the host
checks them with `applyCommand`, gives each a sequence number and broadcasts them, and every
peer applies them in that order. That works only if every peer computes the same state from
the same commands, in any browser. This change lays the groundwork:

- **Integers only.** Lengths are whole millimetres and angles whole tenths of a degree, in
  the state and in commands (`Mm = z.number().int()`), so state is exact and identical on every
  engine. The input edges round before building a command: the drag rounds its final position
  with `Math.round`. Inside `apply`, anything computed from half-sizes (an odd base, or the
  table's ±914.5 edges) is rounded once with `roundMm(v)`, which is `Math.round(v)` with `-0`
  turned into `0`. That includes the clamp limits and the clamped result. Commands whose
  arguments aren't integers fail with `invalid-position` (`PointSchema` check), and decoding
  fails with `invalid-shape`. Angles use the same rule when rotation arrives.
- **Display units are a view concern.** Inches and centimetres are converted only for display.
  A 6″ move stores 152 mm (152.4 rounded), and the 0.4 mm difference disappears at display
  precision.
- **Canonical encoding.** `encodeJson` stringifies the output of `schema.parse`. Zod rebuilds
  objects in the schema's key order, and `JSON.stringify` writes numbers in their shortest
  round-trip form and `-0` as `0`, so the encoding is canonical with no extra code. The
  `state.canonical` tests guard it. A later change adds `hashState` (SHA-256 of this text)
  for detecting peers whose states have diverged.
- **Determinism, enforced by lint.** `packages/core/src/**` gets a Biome override:
  `noRestrictedGlobals` denies `Date`, `performance` and `crypto`, and a Grit plugin
  (`biome/plugins/core-determinism.grit`) rejects `Math.random`, the trigonometric,
  hyperbolic, exponential and logarithmic `Math` functions, `Math.pow`, `Math.cbrt`,
  `Math.hypot`, and the `**` operator. These have no bit-exact guarantee across engines.
  `Math.round`, `floor`, `ceil`, `abs`, `min`, `max`, `sign`, `trunc` and `sqrt` (correctly
  rounded by IEEE 754) stay allowed. A spike confirmed the plugin flags exactly these. When a
  later command needs rotation, deterministic helpers (for example table-based or polynomial
  sin/cos) go in one reviewed module that the override excludes.
- **Randomness and new IDs travel in `args`.** A command that creates an entity carries its new
  ID, generated by whoever issues the command. A dice command will carry the results, rolled by
  the host. `apply` never generates them, which is why `createNewGame` takes `newId` and lives
  outside the command path.

### 2c. Code style: pure functions over data, thin edges, no classes

- **Decisions are pure functions over plain data.** In `core` they return new immutable
  objects (`applyCommand`). In view logic they return new data (`stepCamera`, `reduceDrag`,
  `reduceCameraInput`). Data is plain objects and tagged unions, typed from Zod schemas where
  it's persisted or sent.
- **Edges are factory functions.** Anything that touches the DOM, Three objects, the render
  loop or storage is an `attach…`/`create…` function that keeps its current value in a closure,
  calls the pure functions, applies their results, and returns a small handle
  (`{ update(dt), dispose() }`, or the store's `{ getState, dispatch, subscribe }`). Mutation
  is allowed only here and on Three objects (allocating new Three objects per frame would
  hurt performance).
- **No classes,** enforced by a Grit plugin (`biome/plugins/no-classes.grit`) over
  `packages/{core,app,server}/src/**`. It matches class declarations, class expressions and
  default-exported classes, and allows only `extends Error` for thrown programming errors. A
  spike confirmed it flags `class X {}`, `class X extends Map<…> {}`, `const X = class {}` and
  `export default class {}`, and allows `class E extends Error {}`. Why: tests drive the pure
  functions with plain data, with no instances, DOM or canvas, which is faster and
  deterministic. Plain data can be validated and serialized with Zod like the rest of the
  model. And Node's type stripping rejects constructor parameter properties anyway.
- *Alternatives:* classes for controllers (rejected: they mix state, logic and side effects,
  and testing needs instances and mocks); a reactive library such as RxJS for input
  (rejected: heavier than a reducer plus a closure, and less familiar).

### 3. Renderer (`app/src/renderer/`): React Three Fiber, 1 unit = 1 mm (`table.*`, `drag.*`, `camera.*`)

- React Three Fiber 9 on Three.js r187. No drei for now: the RTS camera is custom, and drei
  can be added when a feature needs it.
- **R3F is a thin layer,** so that switching to plain Three.js later means rewriting only
  the scene components and the render loop:
  1. *Logic lives in plain TypeScript* (§2c). Pure functions decide everything, and the edge
     factories `attachCameraInput` and `attachDragInput` connect them to DOM events, Three
     objects and the stores, returning `{ update(dt), dispose() }`. Components only call the
     factories and dispose of the results. No game or camera logic lives in hooks or JSX.
  2. *Input comes from DOM events on the canvas,* hit-tested with our own `THREE.Raycaster`
     against objects by name (`stand:<id>`). R3F's mesh pointer events (`onPointerDown` and
     friends) and `<Canvas>` event handling are not used (`events={() => ({ enabled: false,
     priority: 0, compute: () => {} })}`, or the equivalent option).
  3. *Per-frame work mutates Three objects directly,* in one `useFrame` that calls the
     edges' `update(dt)`. React state never changes per frame, and each stand component
     subscribes only to its own stand (a selector by ID), so a move re-renders one component.
  4. *Tests never touch R3F internals.* They assert on the stores, the camera parameters, and
     Three objects looked up by name in the scene.
  The scene graph is reached through one `getScene()` accessor that both the test bridge and
  the tests use.
- Mapping from core to Three: core `(x, y)` → Three `(x, 0, -y)`, with Three's y axis up. Heights
  are in mm. Camera `near = 1`, `far = 20000`.
- Objects carry stable names for tests: `table`, `stand:<id>`, `stand-front:<id>`.
- Colours: the table is a flat felt green (`#4a7a46`), stand bases are neutral grey
  (`#8a8f98`) and the front edge is red (`#c0392b`). The scene background reads the CSS
  variable `--background` at mount time and again on theme change (`theme.scene`).
- **Camera.** `app/src/logic/camera.ts` holds pure functions: `poseFromParams`, `pan(params, dir, dt)`,
  `orbit(params, dx, dy)`, `zoomAt(params, factor, rayHit | null)`, `frameTable(table,
  viewport, fov)`, `clampFocus`, plus `stepCamera(params, input, dt) → params`, which applies held keys and edge
  zones. `CameraInput` is plain data: held pan directions, pointer position, the orbit drag in
  progress. `reduceCameraInput(input, event) → input` turns DOM-derived events into it. The
  edge factory `attachCameraInput` keeps the parameters in a small store (view state, separate
  from the game state). It listens to DOM events on the canvas
  (pointer, wheel with `preventDefault`, `contextmenu` prevented) and to key events on
  `window`. Key events are ignored when the event target is inside a menu or form control, or
  when a Radix menu is open (`camera.key-pan#menu-open`). Every frame, `update(dt)` calls
  `stepCamera` and writes the pose to the Three camera in `useFrame`. React state
  never changes per frame.
- **Time is injected.** `stepCamera` and `update(dt)` take the elapsed seconds. The render loop
  passes the real delta (capped at 0.1 s). Unit tests call `stepCamera` with fixed steps (for
  example 30 × 1/60 s for "held 0.5 s"), and integration tests call the edge's `update` the same
  way, instead of sleeping, so the timed scenarios are deterministic.
- **Drag.** `DragState` is a tagged union: `{ kind: "idle" }` or `{ kind: "dragging", standId,
  offset, start, preview }`. `reduceDrag(state, event, game) → { state, command? }` is pure: it
  returns the next state and, on a release that moved the stand, the `stand.move` command to
  dispatch. The edge factory `attachDragInput` handles `pointerdown` (button 0, Ctrl not held)
  on the canvas. If the raycast hits a `stand:<id>` object, a drag starts. It records the grab offset
  (the table point hit minus the stand centre), calls `setPointerCapture` so a release outside
  the window still arrives (`drag.move#release-outside`), and sets the cursor. Each pointer move,
  and each frame while edge-panning, casts the last pointer position onto the plane z = 0,
  subtracts the offset, clamps and writes the preview straight into the stand's Three object. `pointerup`
  dispatches a single `stand.move` only if the position changed. Escape restores the start
  position and ends the drag without dispatching. Right-button presses never start a drag.
- `WebGL2RenderingContext` support is probed with `canvas.getContext("webgl2")` before mounting
  the `<Canvas>`. If it fails, the fallback message from `table.webgl-missing` is shown.

*Alternatives:* plain Three.js (rejected: we would hand-write the state→scene sync that R3F
already provides; raw Three remains reachable through refs); Babylon.js (heavier, and agents
know it less well); drei `OrbitControls` or `MapControls` (rejected: they don't do edge pan,
zoom-to-cursor with our clamps, or injected time).

### 4. App: Vite SPA, Tailwind 4, shadcn/ui (`shell.*`, `theme.*`)

- Vite 8 + `@vitejs/plugin-react`, React 19, Tailwind CSS 4 (`@tailwindcss/vite`), and
  shadcn/ui components (`button`, `dropdown-menu`) vendored into
  `packages/app/src/components/ui/`, adapted to the repository's lint rules (relative imports
  with extensions, no `@/` alias).
- Theme: the shadcn CSS variables, light in `:root` and dark in `.dark`. The `dark` class on
  `<html>` is the observable theme. The choice is saved with `encodeJson(ThemeChoiceSchema, …)`
  (`z.enum(["light", "dark", "system"])`) under `localStorage["wargaming.theme"]` and read with
  `decodeJson`. Any failure means `"system"`. A small inline script in `index.html` sets the
  class before first paint (`theme.persist#reload`). It cannot load Zod, so it parses nothing:
  it compares the raw stored text with the exact encodings `"\"light\""` and `"\"dark\""`
  and otherwise follows the OS. A `ThemeProvider` keeps the class, `localStorage` and a
  `matchMedia("(prefers-color-scheme: dark)")` listener in step. next-themes is not used because it is built around Next.js.
- The toolbar is a fixed 48 px bar and the 3D view fills the rest (`shell.toolbar`).
- **Test bridge.** `window.__wargaming = { getState(), getCamera(), setCamera(params),
  commandCount() }` is installed in every build. The production e2e test (`server.e2e`) uses it
  to read results without parsing pixels. It is read-only apart from `setCamera`, which only
  changes the view.

*Alternatives:* Next.js (rejected: route handlers cannot upgrade to the WebSockets that
signalling will need, and server rendering brings nothing to a client-only canvas); no UI
framework yet (rejected: the user wants shadcn from the start).

### 5. Server: Hono on Node (`server.*`)

- `packages/server/src/main.ts` runs with `node` (type stripping, no build step).
  `createApp({ staticDir })` returns the Hono app, so tests can mount it on port 0 against a
  fixture directory. `config.ts` is the only file allowed to read `process.env` (a Biome
  override). It validates `PORT`, and an invalid value exits with code 1 and the message
  `Invalid PORT "<value>": expected an integer from 1 to 65535` on stderr.
- JSON responses go through `jsonResponse(c, schema, value, status)`, which sends
  `encodeJson(schema, value)` with `content-type: application/json`. Hono's `c.json` and
  `c.req.json()` are not used, and request bodies are read as text and decoded with
  `decodeJson`. `HealthSchema` and `ApiErrorSchema` are in §2a.
- Static files come from `@hono/node-server/serve-static`. The SPA fallback serves `index.html`
  for GET paths without an extension and outside `/api/`. Cache headers follow
  `server.static#caching`.
- Later, `/api/*` and WebSocket signalling (`@hono/node-ws`) live here.

*Alternatives:* Fastify (heavier, and nothing here needs it); plain `node:http` (we would
hand-roll MIME types, caching and the fallback).

### 6. Docker image

A root `Dockerfile` with two stages on `node:24-slim`:

1. **Build:** `corepack enable`, `yarn install --immutable` with
   `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, then `yarn workspace @wargaming/app build`, then
   `yarn workspaces focus @wargaming/server --production`.
2. **Runtime:** copy `packages/server`, `packages/core`, their production `node_modules` and
   `packages/app/dist`.
   The image runs as `USER node` with `ENV PORT=8080`, `EXPOSE 8080`, a `HEALTHCHECK` using
   `node -e "fetch('http://localhost:'+process.env.PORT+'/api/health')…"`, and
   `CMD ["node", "packages/server/src/main.ts"]`.

The image runs exactly the entrypoint that `server.e2e` exercises. A `.dockerignore` excludes
`node_modules`, `reports` and `.git`.

*Alternatives:* distroless (no shell for debugging in the homelab, and the size gain is
small); Bun (a different runtime from the one tests run on).

### 7. Testing: unit tests first

Every decision is a pure function (§2c), so most scenarios are proved by fast Node unit tests.
Browser tests prove only the wiring that pure code can't observe.

| Layer | Share | Tool | What | Where |
|---|---|---|---|---|
| Unit | Nearly every scenario | vitest, Node | `core` (state, commands, codec, integer rounding) and all view logic in `app/src/logic/`: `stepCamera`, `reduceCameraInput` (key codes, wheel units, Ctrl+left, menu-open), `reduceDrag` (offset, clamp, Escape, click), `frameTable`, `zoomAt`, `parseThemeChoice` | `core/test`, `app/test/unit` |
| Browser integration | One wiring test per edge and per thing only a browser shows | vitest browser mode, Chromium, headless | Real DOM events reach `attachCameraInput` and `attachDragInput`; the scene reflects the state (`table.render`); cursors (`drag.cursor`); pointer capture (`drag.move#release-outside`); the page not scrolling and no context menu; the theme class, menu and `theme.scene`; the WebGL fallback | `app/test/browser` |
| Server | | vitest, Node | `createApp` on port 0 with `fetch`; `PORT` by spawning `main.ts` | `server/test` |
| e2e | One or two | vitest, Node + `playwright` library | Builds the app once (`globalSetup`), starts `main.ts` on a free port, drives Chromium at 1280 × 800 (`server.e2e`, `theme.persist#reload`) | `server/test/e2e` |
| Engine smoke | One file | vitest browser mode, Chromium + Firefox + WebKit | `shell.browsers#engines` | `app/test/browser/engines.test.tsx` |

- **The lowest layer that can observe a scenario proves it.** For example,
  `camera.key-pan#forward` is a unit test: `reduceCameraInput` with `{ code: "KeyW" }` held,
  then 30 steps of `stepCamera`. `drag.cursor#states` needs a browser. `/breakdown` writes
  which layer proves each scenario into the ticket, and the reviewer checks it.
- **`app/src/logic/` is pure by lint.** A Biome override there denies the globals `window`,
  `document`, `navigator`, `localStorage`, `HTMLElement`, `requestAnimationFrame` and
  `performance`, and the imports `react`, `react-dom`, `three`, `@react-three/fiber` and
  `@react-three/drei` (`style/noRestrictedImports`). Logic code takes DOM-derived data (for
  example `{ code, key, ctrlKey, button, deltaY, deltaMode }`), never DOM objects.
- **Coverage is a gate.** `yarn test` runs vitest V8 coverage over `packages/core/src/**` and
  `packages/app/src/logic/**`, and fails below **95% of lines and functions and 90% of
  branches**. Edges, components and the server are excluded; their wiring is proved by the
  integration and e2e tests. Thresholds live in each package's vitest config and can only be
  raised without a human.

- Each package's `test` script writes `reports/tests/<package>.json`. Packages with both Node
  and browser tests use vitest `projects`, which write one report.
- The browser viewport is 1280 × 800. Browser tests mount the canvas in a sized container
  (for example 1280 × 720 for `camera.initial#framed`).
- OS colour-scheme scenarios use a vitest browser command (`commands` in the config) that
  calls Playwright's `page.emulateMedia({ colorScheme })`.
- `theme.persist#reload` runs in the e2e suite: after choosing Dark and reloading, it blocks
  `/assets/*.js` with `page.route(..., r => r.abort())`, reloads, and checks the `dark` class
  on `<html>`. Only the inline script could have set it.
- The WebGL-missing scenario stubs `HTMLCanvasElement.prototype.getContext` to return `null`
  for `"webgl2"`.
- No screenshot tests: software rendering differs between machines. Assertions read state, not
  pixels.
- Tests need the browsers locally: `yarn playwright install chromium firefox webkit` once (in
  the README).

### 8. Lint and TypeScript configuration

- Allowed `biome.json` changes, and only these: enable `correctness/noUndeclaredDependencies`;
  extend the test override (`noExcessiveLinesPerFunction` off) to `**/*.test.tsx`; turn
  `noProcessEnv` off for `packages/server/src/config.ts` and `**/vite.config.ts`,
  `**/vitest.config.ts`; turn `noConsole` off for `packages/server/src/main.ts` (startup and
  fatal error lines). Any other relaxation is a gate change and needs a human.
- **JSON ban** (a stricter gate): an override for `packages/{core,app,server}/**`,
  excluding `packages/core/src/codec.ts`, sets `style/noRestrictedGlobals` to deny `JSON` and
  adds a Grit plugin `biome/plugins/no-json-method.grit` that rejects any `.json(...)` call
  (`Response.json()`, Hono's `c.json`/`c.req.json()`). Test files are not exempt: they use the
  codec too. A spike confirmed both rules fire only inside the override's folders, so the
  factory package is untouched.
- **Class ban** for `packages/{core,app,server}/src/**` (a stricter gate), as described in §2c.
- **Determinism ban** for `packages/core/src/**` (a stricter gate), as described in §2b.
- Per-package `tsconfig.json` extends `tsconfig.base.json`. `app` adds
  `"lib": ["es2024", "dom", "dom.iterable"]`, `"jsx": "react-jsx"` and `"types": ["vite/client"]`.

### 9. CI (protected: one ticket, merged by a human)

`ci.yml` changes so that the `test` job runs
`yarn playwright install --with-deps chromium firefox webkit`
(caching `~/.cache/ms-playwright`) before `yarn test`. A new `docker` job runs
`docker build -t wargaming-simulator .`, starts the container with `-p 8080:8080`, waits for
`/api/health` to return 200 (60 s timeout) and stops it. Tickets whose tests run in the browser
are blocked by this ticket.

### 10. Commands

Root `package.json`:
- `yarn dev`: `yarn workspace @wargaming/app dev`, the Vite dev server at
  http://localhost:5173.
- `yarn start`: build the app, then `node packages/server/src/main.ts` at
  http://localhost:8080 (prod-like).
- `yarn build`: build the app.

## Risks / Trade-offs

- [SwiftShader WebGL is slow, and Chrome may drop the software fallback] → Scenes in tests are
  tiny; the headless shell version is pinned through the Playwright version; if the fallback
  goes away, pass `--enable-unsafe-swiftshader` in the provider's launch options.
- [Firefox or WebKit may lack WebGL 2 in headless mode on Linux CI; only macOS was checked] →
  The CI ticket proves it on the first run. The fallback is the engine's software-GL launch
  flag (Firefox `webgl.force-enabled`, WebKit through Playwright's `--use-gl=swiftshader`
  equivalent). If neither works, that ticket escalates instead of dropping the engine.
- [Engine-specific bugs outside the smoke path (for example a Safari-only pointer quirk in
  orbit) are not caught by CI] → The smoke covers the riskiest paths (WebGL, pointer drag, wheel,
  keys). Any engine bug found by hand gets a scenario added to `engines.test.tsx`.
- [Windows and macOS are never exercised in CI] → Cross-platform script rules above;
  OS-specific bugs are found by hand. Revisit if they show up.
- [Browser tests are slower than unit tests] → Keep pure maths in unit tests, and integration
  tests to one mount per file where possible.
- [React re-renders could hurt frame rate when there are many units] → Per-frame updates
  mutate Three objects; React state changes only when a command is applied or the theme
  changes, and per-stand selectors keep a move to one re-render. If R3F still proves too
  costly, the thin-layer rules make a switch to plain Three.js a rewrite of the scene
  components and loop only. Draw calls (instancing for armies) are the bigger
  performance issue, and they cost the same either way.
- [Hand-written camera controls are more code than drei's] → The maths is pure and covered by
  unit tests, and the input wiring by integration tests.
- [The test bridge exists in production builds] → It is read-only apart from the view, and the
  game is local and single-player. Revisit when multiplayer arrives.
- [Browser-test tickets wait on a human-merged CI change] → The CI ticket has no dependencies,
  so breakdown can schedule it first.

## How to run it

From a fresh checkout:

```sh
corepack enable && yarn install && yarn dev
```

Then open http://localhost:5173. The prod-like run is `yarn start` (http://localhost:8080), and
the image is `docker build -t wargaming-simulator . && docker run --rm -p 8080:8080
wargaming-simulator`. The README's "Running it" section carries these commands.
