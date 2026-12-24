# Architecture

The modules, how they interact, and the rules that hold across all of them. Behaviour is in
`openspec/specs/`. Decisions, with the alternatives they rejected, are in each change's
`design.md` under `openspec/changes/archive/`. Module details are in the code.

## Stack

TypeScript everywhere, run directly by Node and Vite, with no library builds.

| Area | Uses |
|---|---|
| Game model | Zod, nanoid |
| App | Vite, React, Three.js through React Three Fiber, Zustand, Tailwind, shadcn/ui (vendored) |
| Server | Hono on Node, shipped as one Docker image |
| Tests | vitest, in Node and in browser mode; Playwright |
| Tooling | Yarn workspaces, Biome with Grit plugins, OpenSpec |

## Modules

```
packages/app                                 packages/server
  src/shell/     page, menus, dialogs, wiring   serves the built app and /api
  src/renderer/  3D scene, input, view stores        │
  src/logic/     pure view logic                     │
        │                                            │
        └──────────────► packages/core ◄─────────────┘
                         game state, commands, geometry, history, files

packages/factory   the `yarn factory` gates; independent of the product
```

- Imports point down: `shell → renderer → logic → core`. `server` serves the app's built files
  and never imports `app`.
- `core` has no DOM or Node types and depends only on Zod and nanoid, so an AI, a network host
  or a headless test can reuse it.
- Packages have no barrels: import the file, as in `@wargaming/core/model/footprint.ts`.
- Code for one game lives in a `triumph/` folder within its layer.

## How a change to the game flows

1. An input handler in `renderer/` or a dialog in `shell/` calls pure functions in `logic/` to
   turn input into a command. Previews use the same `core` functions as the command, so what is
   previewed is what happens.
2. The command goes to `core`'s game store. `dispatch` is the only way to play a change.
3. `core` applies the command and returns a new state or an error. Each successful command is
   one step of the history, which gives undo, redo, saving and autosave.
4. Components subscribe to the part of the state they draw.

## Rules

- **Pure core, thin edges.** Decisions are pure functions over plain data. Code that touches the
  DOM, Three, storage or the clock is a small `attach…` or `create…` function around them. No
  classes.
- **Deterministic.** Every peer computes the same state from the same commands. Commands carry
  their random results, new IDs and times; `core` never generates them. Stored numbers are
  rounded to a fixed grid, and trigonometry goes through a lookup table.
- **Schemas first.** Every stored or sent shape is a Zod schema, and all JSON goes through
  `core`'s codec.
- **Old files keep loading.** New state fields are optional, and absent, never `undefined`, when
  empty. Catalogue IDs are never dropped.
- **Game state and view state are separate.** Camera, selection, previews and preferences live
  in Zustand stores built on `createViewStore`, never in the game state. `App` creates the
  stores and passes them down; there are no global stores. The game store is `core`'s own.
- **Game packs are data.** A pack says what a game offers, by catalogue ID. Shared code asks the
  pack, or a named function such as `terrainLimits`, and never tests for a game itself. `core`
  applies every command in any game.
- **Side effects are injected.** Time, randomness, files, storage and asset loaders come in as
  arguments, so tests never wait on the network or a clock.
- **Tests sit at the lowest layer that can observe the scenario.** They read state and named
  scene objects, never pixels.
