# wargaming-simulator

A tool to play wargames, built by a spec-driven software factory: a human approves specs,
agents implement them, and mechanical gates decide what merges.

The app is live at https://wargaming.saltares.dev, hosted in the homelab.

## Releases

Every merge to `main` goes live once CI passes on it. The "Release" workflow
(`.github/workflows/release.yml`) builds the image of the commit CI tested, pushes it to
`ghcr.io/dsaltares/wargaming-simulator` (tags `main` and `sha-<commit>`), and runs
`.github/deploy/deploy.sh` on the host over SSH. A release succeeds only when the host runs that
commit and reports itself healthy; it then ends with `wargaming-simulator is running <commit>`.
Releases queue one after another and are never cancelled; merges in quick succession skip to the
newest.

A failed release fails its "Release" run in the repository's Actions tab, and GitHub emails about
it. The run's log has the reason and the container's last 50 log lines.

To go back, re-run an older successful "Release" run (GitHub keeps them for 30 days), or revert the
change on `main`.

The workflow needs, in the `production` environment or the repository:

| Kind | Names |
|---|---|
| Secrets | `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` |
| Variables | `DEPLOY_COMPOSE_DIR`, `DEPLOY_SERVICE` |

## Requirements

| Tool | Version | Notes |
|---|---|---|
| Node.js | 24 (see `.nvmrc`) | Runs TypeScript directly; no build step |
| Yarn | 4.19 | Via corepack: `corepack enable` |
| git | any recent | |
| [GitHub CLI](https://cli.github.com) `gh` | 2.x, authenticated | Every factory command that reads tickets or PRs |
| [Claude Code](https://claude.com/claude-code) | latest | Runs the factory roles (skills in `.claude/skills/`) |
| Orca | latest | Runs `/build`: worktrees and agent sessions per ticket |

## Setup

```sh
corepack enable
yarn install
yarn check          # typecheck, lint, tests, spec gate
```

Once per repository, a repository admin runs `.github/setup.sh` to create the labels, enable
squash auto-merge and install the ruleset on `main`.

## Running it

```sh
corepack enable && yarn install && yarn dev
```

Then open http://localhost:5173.

| Command | |
|---|---|
| `yarn dev` | The app at http://localhost:5173: Vite, and the server on 8080 restarting on changes, which Vite proxies `/api` to. Ctrl+C stops both |
| `yarn start` | Builds the app, then serves it with the production server at http://localhost:8080 (`PORT` changes the port) |
| `yarn build` | Writes the production app to `packages/app/dist` |
| `yarn seed` | Puts back the two accounts below in the local database |
| `yarn migrate:down` | Undoes the last applied migration of the database `DATABASE_URL` names, and prints its name. **It deletes everything the undone tables hold** |
| `docker build -t wargaming-simulator . && docker run --rm -p 8080:8080 -v wargaming-data:/data -e BETTER_AUTH_URL=http://localhost:8080 -e BETTER_AUTH_SECRET="$(openssl rand -base64 32)" wargaming-simulator` | The production image at http://localhost:8080, keeping its database in the `wargaming-data` volume. It needs both settings: its public address, and a secret of 32 characters or more. A new secret signs everyone out; the data stays |

The server keeps its data in one SQLite file, `.data/db.sqlite` by default, and applies pending
migrations when it starts. Delete `.data/` to start over. Settings are listed in `.env.example`:
copy it to `.env`, which `yarn dev` reads.
Google sign-in needs `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, both or neither: without them
everything else works, with no Google sign-in (see [Google sign-in](#google-sign-in)).

`yarn seed` makes two confirmed accounts in that database, ready to sign in to, even while
`yarn dev` runs. Running it again puts them back as they were, and touches no other account:

| Email | Username | Password |
|---|---|---|
| `ana@example.com` | Ana | `password1234` |
| `bo@example.com` | Bo | `password1234` |

To be both players at once, sign in to the second account in another browser or a private window.

### Playing online

"Play online" on the home page opens the online games at `/games`, for signed-in players with a
username. To play a game together with `yarn seed`'s accounts:

1. Sign in as Ana, choose "Play online" and then "New game", create a Triumph! game, and click
   "Open table".
2. On the game's page, copy the invite link. Open it in a private window, sign in as Bo, join, and
   click "Open table".
3. Add and move units in one window, roll dice, and undo from the other. Both show the same.
4. Stop `yarn dev` and start it again: both tables say they are reconnecting, and then go on where
   they were. Under `yarn dev` the page also reloads once Vite is back.
5. As Ana, choose "Game", "Finish game…", "Bo won" and "Finish". Bo's table says so at once, and
   neither table can be changed.
6. Choose "Game page" and "Reopen game": the game goes on where it was. As Bo, choose "Game" and
   "Concede…": Ana wins.
7. Choose "Play online" and "Past games": the game is there, with "Ana won, Bo conceded".

A game is public, listed under "Open games" for anyone to join, or private, joined with its password
or its invite link. Each page of the online games refreshes every 5 seconds while it is shown. A
game left with one player for 7 days is deleted, or after 90 days if its table was ever changed.

A game's table is at `/games/<id>/table`, for its players only. The server orders everyone's
changes, stores each one before the others see it, and sends it to every open table over a
WebSocket at `/api/live`. The server draws every roll and reroll, of the Dice panel, the "Terrain
card" dialog and the "Set up battle" wizard: a table asks for the dice, waits for them with its roll
buttons, "Undo" and "Redo" off, and reads "Rolling…" after a second. Anyone at the table can undo
and redo anyone's step. Selections,
measurements and the camera stay each player's own. While the connection is down, a table can be
looked at but not changed, and it catches up once it is back. Leaving the game closes its table.

Any player of a game with two or more players can finish it, on its page or in its table's "Game"
menu: one or several winners, a draw, or no result. With exactly two, "Concede…" makes the other
one the winner. A finished game's table can be looked at but not changed, and "Reopen game" on its
page clears the result. A game with two or more players and no change for 90 days is finished as
"Abandoned". Finished games are listed at `/games/past`, the latest first, and don't count towards
the 20 games a player can be in. Only their players see them, until each has removed the game from
their games or deleted their account.

### Google sign-in

"Continue with Google" on `/sign-in` and `/sign-up` makes an account from a Google account, or signs in to the
account with the same address. The account page connects and disconnects Google; disconnecting needs a
password first. The buttons show only when the server has both Google settings. To set it up for a local run:

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an OAuth client of
   type "Web application" whose authorized redirect URIs include
   `http://localhost:5173/api/auth/callback/google` (`yarn dev`) and
   `http://localhost:8080/api/auth/callback/google` (`yarn start`).
2. Copy `.env.example` to `.env` and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to the client's.
3. Run `yarn dev`, open http://localhost:5173/sign-up, click "Continue with Google", and choose a username.
4. On the account page "Disconnect Google" waits for a password: choose "Set a password", open the link the
   server prints, sign in with it, then disconnect and connect Google.

Until its consent screen is published, only the client's test users can sign in. Tests never reach
Google: they answer its token address with a replaced `fetch` (`packages/server/test/support/fake-google.ts`).

The server never undoes a migration, and refuses a database that a newer version migrated. To go
back a version, stop the server and run `yarn migrate:down` from the newer version, once for each
migration the older one doesn't have, before starting the older one. Whatever the undone tables
hold is deleted, so copy the database first if you want to keep it.

### Controls

| Input | |
|---|---|
| Click a stand | Selects its unit; click empty table to clear |
| Shift+click | Adds or removes a unit from the selection |
| Alt+click, Alt+Shift+click | The same, for single stands |
| Drag a stand | Moves the selected units as one group |
| Alt+drag a stand | Moves single stands; stands held in close order don't move |
| Drag the rotate handle | Turns the selected unit or stand; Shift snaps to 15° |
| Q / E | Turns the selected unit or stand 15° left / right, 1° with Shift |
| Delete or Backspace | Removes the selected units or stands |
| Escape | Cancels a drag or turn, else clears the selection |

Alt is Option on macOS. Some Linux window managers take Alt+drag to move windows: turn that
off, or remap it to another key, to Alt+drag stands.

Browser tests need Chromium, Firefox and WebKit. Install them once:

```sh
yarn playwright install chromium firefox webkit
```

## Working on the project

Behaviour is specified in `openspec/specs/` and changes go through the factory. The full
walkthrough is in [`docs/workflow.md`](docs/workflow.md); what to build next is in
[`docs/roadmap.md`](docs/roadmap.md).

1. **`/intent`**: in Claude Code, describe what you want. The agent questions you, writes an
   OpenSpec change (proposal, spec deltas with IDs, design) and opens a PR. You review and merge it.
2. **`/breakdown <change-id>`**: turns the merged change into a GitHub epic with tickets.
3. **`/build <epic>`**: in Orca, one tick of the factory. It starts implementers and reviewers
   for ready tickets; run it again (or with `/loop`) until the epic is done.
4. **Try it**: when every scenario is proved, you're told the command to run the change. Merge
   the archive PR; feedback goes back into `/intent`.

PRs that touch the factory, CI, skills, settings or specs are labelled `needs-human` and are
never auto-merged: you merge them.

| Command | |
|---|---|
| `yarn check` | Everything CI runs |
| `yarn test` | Tests; JSON reports go to `reports/tests/` |
| `yarn spec` | The spec gate: `openspec validate --strict` plus ID, clarification and architecture length checks |
| `yarn format` | Format and apply safe lint fixes |
| `yarn factory status` | Which requirements are defined, implemented and proved |
| `yarn factory --help` | Gates: `check spec\|tickets\|pr\|epic`, `next`, `ready`, `escalate` |
| `yarn openspec …` | OpenSpec CLI (`list --specs`, `show`, `validate`) |

## Where things are

| Path | What |
|---|---|
| `openspec/constitution.md` | Project-wide principles every change is checked against |
| `openspec/specs/` | The living specs; `factory/` specifies the factory itself |
| `openspec/changes/` | In-flight changes; `archive/` holds merged ones |
| `docs/workflow.md` | How to drive a change from idea to `main` |
| `docs/roadmap.md` | What to spec next: Now, Next, Later, Done |
| `docs/factory/conventions.md` | Issue formats, labels, review protocol |
| `packages/core/` | `@wargaming/core`: the pure game model (Zod schemas, commands), and the games' names, player limits and new games the server reads |
| `packages/core/src/shared/` | The shared history of an online table: changes, steps, their order, undo and redo, and the state's hash |
| `packages/app/` | `@wargaming/app`: the Vite + React app |
| `packages/app/src/pages/` | The pages: home, accounts (Google sign-in in `google-sign-in.tsx` and `ways-to-sign-in.tsx`), privacy, the online games (`games-page.tsx`, `new-game-page.tsx`, `game-page.tsx`, `past-games-page.tsx`), finishing a game (`finish-game-dialog.tsx`, `concede-dialog.tsx`, `reopen-game-dialog.tsx`, `finished-game.tsx`) and a game's shared table (`shared-table-page.tsx`, which opens the WebSocket) |
| `packages/app/src/logic/shared-game.ts`, `packages/app/src/shell/shared-store.ts` | A shared table's game store: one's own changes shown at once, others' steps as they arrive |
| `packages/server/` | `@wargaming/server`: the Hono server for the built app and `/api/` (accounts, online games and their tables, email, database) |
| `packages/server/src/auth/` | Better Auth's set-up: sessions, limits, and Google sign-in with the defaults it switches off (`google.ts`) |
| `packages/server/src/account/` | An account's ways to sign in (password, Google), for the `account` procedures in `src/trpc/router.ts` |
| `packages/core/src/model/game-result.ts`, `packages/app/src/logic/result-text.ts` | A finished game's result: what a browser sends, what the server answers, and how it reads |
| `packages/server/src/lobby/` | The online games: create, join, leave, finish, reopen and list past ones (`results.ts`), the limit on password guesses and the hourly clean-up, which also finishes abandoned games |
| `packages/server/src/table/` | The games' tables: the WebSocket at `/api/live`, the live games in memory, and their steps in the database |
| `packages/server/src/db/migrations/` | The database's migrations, applied in order when the server starts |
| `packages/server/scripts/` | `yarn dev`, `yarn start` and `yarn seed` |
| `packages/server/test/e2e/` | End-to-end tests: the built app and the server in Chromium, with `yarn seed`'s accounts, and Google answered by the fake in `test/support/fake-google.ts` (loaded with `node --import`) and a page of links standing in for Google's (`google-page.ts`) |
| `Dockerfile` | The production image: the server and the built app |
| `.env.example` | The server's settings, for a local `.env` |
| `.data/` | The local database, ignored by git |
| `biome/plugins/` | Grit lint plugins: scenario tests assert, no classes, core determinism |
| `packages/factory/` | The `yarn factory` CLI |
| `factory.config.json` | Models per role, concurrency, caps, protected paths |
| `.claude/skills/` | The roles: intent, breakdown, build, implement, review |
| `AGENTS.md` | The brief every agent reads |
