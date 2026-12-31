# Design

## Context

Builds on `docs/architecture.md` ("Server", "Patterns every change follows"). See proposal.md for why. The
stack was decided in `docs/roadmap.md` (online play, "Decided") and follows Triumph! Army Builder and Macro
Tracker: better-sqlite3, Kysely, Better Auth, Resend and tRPC. Both are Next.js apps, so their code can't be
copied as it is: here plain Node runs TypeScript without a bundler.

A spike on 2026-12-31 ran the stack under Hono on Node 24.16, and the repository's own `tsc` on a copy:

| Question | Found |
|---|---|
| Does Better Auth run without a bundler, on our own tables? | Yes. Sign-up, confirmation, reset, revoked sessions, cascading deletes and a `COLLATE NOCASE` username all behaved as specified |
| Is a failed Kysely migration undone on SQLite? | **No.** `supportsTransactionalDdl` is false, and the failed migration's table stayed. Run in its own transaction, it was undone |
| What about a database from a newer version? | Kysely refuses it and names the unknown migration |
| Can Node load React Email templates? | **No.** Type stripping doesn't cover JSX (`ERR_UNKNOWN_FILE_EXTENSION` for `.tsx`) |
| Does better-sqlite3 need a compiler? | No. 13.2.0 ships binaries for Linux (glibc and musl), macOS and Windows, and loads with Yarn's build scripts disabled. Loaded on macOS only: Docker wasn't running, so CI's image check is the first proof on Linux |
| Can `app` import the router's type? | Yes, `tsc` passes, as long as `router.ts` imports nothing from Node |

## Goals / Non-Goals

**Goals:**
- The database, API and page structure that `google-sign-in`, `game-lobby` and `shared-table` build on.
- Accounts can be tried and tested end to end with no secrets and no network.

**Non-Goals:**
- More than one server process. Limits are kept in memory, and SQLite has one writer.
- WebSockets, which come with `shared-table`.

## Decisions

### 1. Database (`server.database`, `server.migrate`, `server.migrate-failure`)

- `packages/server/src/db/`: `client.ts` opens better-sqlite3 with WAL, `busy_timeout = 5000` and
  `foreign_keys = ON`, and wraps it in Kysely. `schema.ts` has the hand-written table types.
- `migrations/001-accounts.ts` and so on, listed by hand in `migrator.ts`, as in Army Builder: no folder
  scanning, and a missing file is a type error. Shipped migrations are never edited.
- `migrator.ts` wraps every `up` in `db.transaction()`, because of the spike. There is no `down`: going back
  means restoring a backup.
- `main.ts` migrates, then listens. `createApp` takes its dependencies (`db`, `auth`, …) as arguments, so tests
  use an in-memory database.
- Tables are Better Auth's four, named `users`, `sessions`, `accounts` and `verifications` with its own camelCase
  columns, plus `users.username TEXT COLLATE NOCASE UNIQUE`, null until chosen. Sessions and accounts reference the
  user with `ON DELETE CASCADE`. The unique index, not a check beforehand, decides `account.username-rules#race`.
- *Alternatives:* Node's own `node:sqlite` (one dependency fewer, but Kysely has no official dialect for it, and the
  sibling apps use better-sqlite3); Better Auth's own migration command (a second migration system);
  Postgres (a second container for a few thousand rows).

### 2. Sign-in (`account.*`)

- Better Auth, at the latest 1.7 release: at least 1.7.16, since earlier ones have an advisory (it affects
  PostgreSQL rate limits only, so not us). Mounted at `/api/auth/*` in `src/auth/auth.ts`.
- Options: `requireEmailVerification`, `sendOnSignUp`, `autoSignInAfterVerification`,
  `revokeSessionsOnPasswordReset`, `sendOnSignIn: false`, password length 12 to 128, `expiresIn` 400 days (the
  most Chrome keeps a cookie), `updateAge` 1 day, no cookie cache. `onExistingUserSignUp` sends the notice
  of `account.taken`, and `onPasswordReset` confirms the address.
- `name` is required by Better Auth and is stored as `""`. The username is our column, declared as an
  `additionalField` with `input: false`, so only our API sets it and the session carries it. Better Auth's
  username plugin was rejected: it is for signing in by username.
- A failed confirmation link returns to `/username?error=…`, and that page sends it on to `/sign-in` with the
  message.
- **Emails aren't awaited** by the request, so its duration doesn't tell whether an address has an account.
- `account.limits`: Better Auth's limiter does the per-IP rules through `customRules`; `rate-limiter-flexible`, in
  memory, does the per-address rules and the daily total. The per-address rules count requests, not emails sent, so
  they don't tell a new address from a taken one. Limits are on only in production, through config, so
  tests can turn them on. The visitor's address comes from the header named in `IP_ADDRESS_HEADERS`
  (`cf-connecting-ip` behind the homelab's Cloudflare tunnel).
- *Alternative:* limits in a table. Rejected: they would survive restarts, which one container doesn't need.

### 3. API (`account.rename`, `account.delete`, `server.origin`)

- tRPC at `/api/trpc/*` through its fetch adapter, with two mutations: `account.setUsername` and
  `account.delete`. The page reads who is signed in from Better Auth's `useSession`, which also renews the cookie.
  tRPC's own session check passes `disableRefresh`: it couldn't send the new cookie.
- `trpc/router.ts` exports `AppRouter`, and `app` imports that type only, with `@wargaming/server` as a dev
  dependency. The router gets the database and user through its context and imports no Node module. A Biome
  rule on `packages/app` allows `import type` from that one file and nothing else from `server`.
- The username schema (Zod) lives in `core/src/model/username.ts`, for the form and the server.
- One Hono middleware on `/api/*` answers 403 to any request other than GET and HEAD whose `Origin` is present and
  isn't ours. Better Auth has its own check; tRPC has none.
- tRPC and Better Auth encode their own JSON. Our own routes keep `jsonResponse` and the codec, and so does the
  Resend client.
- *Alternative:* gRPC. It needs a proxy or gRPC-Web in browsers, and none of the sibling apps use it.

### 4. Email (`email.*`)

- `src/email/`: `SendEmail` takes `{ to, subject, html, text }` and returns a result, never throws. Two
  transports, as in Army Builder: Resend over `fetch` with a 10-second timeout and no SDK, and one that prints.
- Templates are plain functions that return the subject, HTML and text, over one shared layout function.
- *Alternative:* React Email, as in the sibling apps. Rejected: its JSX would need a build step for the server.

### 5. Pages (`page.*`)

- React Router 8 as a library (`BrowserRouter`), in `packages/app/src/pages/`, a new top layer: `pages → shell →
  renderer → logic`. `main.tsx` renders the routes inside `ThemeProvider`, which moves up out of `App`.
- `/play` is a `lazy` route, so Three.js and the table load only there. It reads the autosave when it mounts, as
  `main.tsx` does today; autosave writes on every change, so leaving loses nothing.
- `/play` makes no request to `/api/`.
- `TanStack Query` with tRPC's integration for the mutations, created outside `/play`. The lobby will need its
  queries.
- `?lighting=basic` and `?thumbnail=<kind>` now go with `/play`: update `openApp` in the e2e tests and
  `scripts/thumbnails.ts`.
- Pages use the existing shadcn components. Forms check with Zod on submit and need no form library.
- *Alternatives:* TanStack Router (typed search parameters, but generated code or much set-up for nine pages);
  wouter (smaller, but no data or navigation blocking if the lobby wants them).

### 6. Settings and running

| Variable | Outside production | In production |
|---|---|---|
| `DATABASE_URL` | `.data/db.sqlite` | `/data/db.sqlite`, set by the image |
| `BETTER_AUTH_URL` | `http://localhost:<port>` | required |
| `BETTER_AUTH_SECRET` | a fixed development value | required, 32 characters or more |
| `RESEND_API_KEY`, `EMAIL_FROM` | emails are printed | emails are printed, with a warning at start |
| `IP_ADDRESS_HEADERS` | unset | optional |

- `config.ts` stays the only reader of `process.env`, and passes everything on explicitly. An `.env.example` lists them.
- `.data/` goes into `.gitignore` and `.dockerignore`.
- `yarn dev` becomes a script that starts the server with `node --watch` on 8080 and Vite on 5173, stops both
  together, and sets `BETTER_AUTH_URL=http://localhost:5173`. Vite proxies `/api` to the server, so the browser
  sees one origin and links in emails open the development app.
- The image creates `/data`, owned by `node`, and declares it a volume. `docker run` now needs `-e BETTER_AUTH_URL`,
  `-e BETTER_AUTH_SECRET` and `-v`: update the README and the `docker` job in `ci.yml`. **`.github/` is a protected
  path**, so that ticket needs a human to merge it. It should also run the image's sign-up once, to prove the
  database on Linux.

### 7. Tests

- Most `account.*` scenarios run against `createApp` with an in-memory database, a `SendEmail` that collects emails,
  and Vitest's fake timers for the hours and days.
- `server.*` scenarios about starting use `spawn-server.ts`, extended to take an environment. Every run gets its own
  temporary `DATABASE_URL`, so tests never touch `.data/`.
- Forms and messages run in browser mode with a fake API. End-to-end tests cover signing up, confirming (the link is read from
  the server's output), choosing a username, renaming, resetting and deleting, and `page.leave`.

## Risks / Trade-offs

- **An address is typed by someone who doesn't own it.** They choose the password, and the owner might follow the
  link. → The email says to ignore it if they didn't ask, and a password reset takes the account back.
- **Anyone at an unlocked computer can delete the account,** since only the username is asked for. → Accepted by the
  human: it works for Google accounts too.
- **A freed username can be taken by someone else.** → Accepted by the human. Later changes refer to players by ID.
- **Old bookmarks to `/` open the home page.** → One click away, and nothing saved is lost.
- **Printed emails hold working links.** → Only when no email service is set, with a warning in production.
- **A native module** ties the image to platforms with a binary. → It ships x64 and arm64 binaries for Linux, macOS and Windows.

## Migration Plan

1. In the homelab repository, before the new image: a volume at `/data`, the variables above, and the volume in
   the backups. Copy the database before each deployment.
2. Going back to the image from before this change is safe: it ignores the database.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. Open http://localhost:5173, choose "Sign up", and enter any address and a password.
2. The confirmation email is printed in the terminal. Open its link, and choose a username.
3. Rename and delete the account from the menu at the top right. "Play solo" opens the table without any of this.

`yarn start` runs the same with the production build at http://localhost:8080. Delete `.data/` to start over.
