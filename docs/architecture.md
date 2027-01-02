# Architecture

The modules, how they interact, and the rules that hold across all of them. Behaviour is in
`openspec/specs/`. Decisions, with the alternatives they rejected, are in each change's
`design.md` under `openspec/changes/archive/`. How to run it is in the `README.md`.

Each package's constraints and traps are in a file of its own. Read those of the packages you
change: [core](architecture/core.md), [app](architecture/app.md), [server](architecture/server.md).

## Stack

TypeScript everywhere, run directly by Node and Vite, with no library builds.

| Area | Uses |
|---|---|
| Game model | Zod, nanoid |
| App | Vite, React, React Router, Three.js through React Three Fiber, Zustand, TanStack Query, Tailwind, shadcn/ui (vendored) |
| Server | Hono on Node, SQLite through Kysely and better-sqlite3, Better Auth, Resend for email |
| Between them | tRPC, over HTTP and, for shared tables, a WebSocket |
| Tests | vitest, in Node and in browser mode; Playwright |
| Tooling | Yarn workspaces, Biome with Grit plugins, OpenSpec |
| Releases | One Docker image, which GitHub Actions deploys to the homelab after CI passes on `main` |

## Modules

```
packages/app                                 packages/server
  src/pages/     routes, accounts, lobby       src/trpc/   the API's router
  src/shell/     the table's menus, dialogs    src/auth/   sign-in and limits
  src/renderer/  3D scene, input, view stores  src/lobby/  online games and who plays in them
  src/logic/     pure view logic               src/table/  the live shared tables
        │                                      src/db/     schema and migrations
        │                                      src/email/  the emails and how they are sent
        │                                            │
        └──────────────► packages/core ◄─────────────┘
                         game state, commands, geometry, files,
                         src/shared/: the history of a shared table

packages/factory   the `yarn factory` gates; independent of the product
```

- Imports point down: `pages → shell → renderer → logic → core`. `server` serves the app's built
  files and never imports `app`. `app` imports only the type of the tRPC router from `server`.
- `core` has no DOM or Node types and depends only on Zod and nanoid, so the server, an AI or a
  headless test can use it. What the app and the server both need lives there.
- Packages have no barrels: import the file, as in `@wargaming/core/model/footprint.ts`.
- Code for one game lives in a `triumph/` folder within its layer.
- `/play` is the local table. It needs no account and makes no request to the API.

## How a change to the game flows

1. An input handler in `renderer/` or a dialog in `shell/` calls pure functions in `logic/` to
   turn input into a command. Previews use the same `core` functions as the command, so what is
   previewed is what happens.
2. The command goes to the game store. `dispatch` is the only way to play a change.
3. `core` applies the command and returns a new state or an error. Each successful command is
   one step of the history, which gives undo, redo, saving and autosave.
4. Components subscribe to the part of the state they draw.

At a shared table only the store differs, so `renderer/` and `shell/` are the same as at `/play`:

1. The store applies the change at once, as pending, and sends it with an ID that recognises a
   resend. Only a roll isn't shown yet: the browser asks for it, and the server draws the dice.
2. The server runs each game's changes one at a time: it checks the seat, applies the change with
   the same `core` functions, stores it in the game's log, and only then sends it to every player.
3. Each browser applies the steps in the server's order, puts its own pending changes back on top,
   and compares a hash of the state with the server's. If they differ, it loads the game again.

One server process holds the live games in memory. The log in the database is the truth, and a
game is replayed from it when it is opened.

## Rules

### Everywhere

- **Pure core, thin edges.** Decisions are pure functions over plain data. Code that touches the
  DOM, Three, storage or the clock is a small `attach…` or `create…` function around them. No
  classes.
- **Schemas first.** Every stored or sent shape is a Zod schema, and JSON goes through `core`'s
  codec, except what tRPC and Better Auth encode themselves.
- **Side effects are injected.** Time, randomness, files, storage, email, `fetch` and asset loaders
  come in as arguments, so tests never wait on the network or a clock.
- **Tests sit at the lowest layer that can observe the scenario.** They read state and named
  scene objects. Only the `pixels` project reads pixels.

### The game

- **Deterministic.** Every peer computes the same state from the same commands. Commands carry
  their random results, new IDs and times; `core` never generates them. Stored numbers are
  rounded to a fixed grid, and trigonometry goes through a lookup table.
- **Old games keep loading**, from files and from the server's database. New state fields are
  optional, and absent, never `undefined`, when empty. Catalogue IDs are never dropped.
- **Game state and view state are separate.** Camera, selection, previews and preferences live
  in Zustand stores built on `createViewStore`, never in the game state. `App` creates the
  stores and passes them down; there are no global stores. The game store is `core`'s own.
- **Game packs are data.** A pack says what a game offers, by catalogue ID. Shared code asks the
  pack, or a named function such as `terrainLimits`, and never tests for a game itself. `core`
  applies every command in any game.

### The server

- **The server decides.** It checks the session, the seat and the limits itself, whatever the app
  shows. A rule about who gets something, such as a seat or a username, holds in one transaction or
  a unique index, never in a check beforehand.
- **Migrations** each have an `up` and a `down`, and never change once shipped. The server runs the
  new ones before it listens; only a person runs a `down`.
- **Settings** come from the environment, and only `config.ts` reads it. `.env.example` lists them.
