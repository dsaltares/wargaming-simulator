# Design

## Context

Builds on `docs/architecture.md` ("Server") and on `accounts` (its design §1 to §5): the database and its migrator,
tRPC, the pages and `rate-limiter-flexible`. The stack was decided in `docs/roadmap.md` (online play, "Decided").

Checked on 2026-12-31, on Node 24:

| Question | Found |
|---|---|
| Does `node-cron` fit? | Yes. 4.7.0 has no dependencies, ships its types, passes `tsc` with `nodenext`, and runs in our process |
| What if a job throws? | It logs the error and runs again at the next match; the process goes on |
| Can its schedule be tested? | Yes. With `Date` and the timers faked, `0 * * * *` in UTC ran at 11:00, 12:00 and 13:00 |
| Can the server read a pack's player limits? | **No.** Packs are in `app/src/logic/packs/`, which the server can't import |

## Goals / Non-Goals

**Goals:**
- Games and their players in the database, for `shared-table` to add the command log to.

**Non-Goals:**
- WebSockets or any push. They come with `shared-table`.
- Columns for later changes (seats' numbers, a finished date). Each change adds its own.

## Decisions

### 1. Tables (`lobby.persist`, `lobby.name`)

`migrations/002-games.ts`. It only creates tables, and changes none of the accounts' ones.

- `games`: `id` (nanoid, 21 characters), `game` (a `GameId`), `name` (null when none was given), `seats`,
  `passwordHash` (null when public), `inviteToken` (nanoid), `createdAt`, and `aloneSince`, null while there are
  two players or more.
- `gamePlayers`: `gameId` and `userId`, together the primary key, both `ON DELETE CASCADE`, and `joinedAt`. Players
  are ordered by `joinedAt` and then `rowid`. An index on `userId` serves "My games".
- An unnamed game's name is worked out when it is read, so no username is copied into a game and
  `account.delete-all` still holds.
- *Alternatives:* a `hostId` on the game (there is no host); one JSON column of players (no foreign key to the user).

### 2. The lobby on the server (`lobby.*`)

- `src/lobby/lobby.ts` has the operations: list, show, create, join, leave and leave-all. Each change is one
  `db.transaction()` that counts and then writes. SQLite has one connection here, so transactions run one after
  another, which settles `lobby.join#race`, `lobby.join#twice` and `lobby.limit`.
- Passwords are hashed and compared **outside** the transaction, since scrypt takes tens of milliseconds and would hold
  up every other request.
- Leaving deletes the row, then deletes the game if it is empty or sets `aloneSince` if one player is left. Joining
  clears it. `account.delete` runs leave-all in its own transaction before it deletes the user: the cascade
  alone would leave empty games behind.
- A join answers with a result, `joined`, `full`, `wrong-password`, `too-many-games`, `too-many-attempts` or
  `not-found`, not an error: the page shows a message for each. Bad input and missing accounts stay tRPC errors.
- `lobby.guesses`: a `RateLimiterMemory` of 5 points in 15 minutes, keyed by player and game. The point is
  taken **before** the password is compared and given back if it is right; otherwise guesses sent all at once would
  get past it. It is on in production only and through config, as the accounts' limits are.
- *Alternative:* a database trigger for empty games. Rejected: the rule would live in two places.

### 3. API (`lobby.access`)

- tRPC router `lobby`: the queries `list` and `game({ id, invite? })`, and the mutations `create`, `join({ id,
  password?, invite? })` and `leave({ id })`, all behind a `playerProcedure` that needs a session **and** a username.
- `game` answers for a player (with `inviteToken`) or for a visitor (without it, with `needsPassword`). They are two
  shapes of a union, so sending the token to a visitor is a type error.
- `router.ts` still imports nothing from Node: hashing, the limiter and the clock come in through `TrpcContext`, as
  types from Node-free files.
- The inputs' Zod schemas are in `core/src/model/lobby.ts`, for the forms and the server, like `username.ts`.
- The existing middleware on `/api/*` already refuses changes sent from other sites (`server.origin`).

### 4. Packs' names and player limits in core (`lobby.create-players`)

`core/src/model/game-id.ts` gets `GAME_CATALOGUE`: each `GameId`'s name and `players: { min, max }`. The packs in `app`
read theirs from it, so each number is written once and `pack.data` doesn't change. An online game has at least
2 seats, whatever the pack's `min`.

- *Alternative:* moving the packs to `core`. Rejected: it moves art and form data that the server has no use for.

### 5. Clean-up (`lobby.clean-up`)

- `src/lobby/clean-up.ts` deletes the games whose `aloneSince` is 7 days old or older, and schedules that with
  `node-cron`: `0 * * * *`, `timezone: "UTC"`, `noOverlap: true`. `main.ts` starts it after migrating, and stops
  it before the server closes.
- The job catches its own errors and logs one line, instead of leaving them to `node-cron`'s logger.
- *Alternatives:* `setInterval` (fewer dependencies, but the human chose `node-cron`, and later jobs will want
  schedules); a cron in the homelab (a second place to deploy); checking the age on every read (rows never go).

### 6. Pages (`lobby.refresh`, `lobby.invite`)

- `games-page.tsx`, `new-game-page.tsx` and `game-page.tsx` in `app/src/pages/`, inside `UsernameRequired` and
  `SignedInOnly`. They import nothing from `shell` or `renderer`, so the 3D code stays out of their chunk.
- Both reading pages use `refetchInterval: 5000` with TanStack Query's defaults: it pauses in a hidden tab and
  refetches when the tab is shown. The 6 seconds in the spec are those 5 and the answer. After a mutation the
  queries are invalidated.
- A refetch that fails keeps the old data, so the message comes from the query's error state. Its built-in
  retries are off for these queries: the interval is the retry. `networkMode: "always"` makes a browser that is
  offline fail like the rest, instead of pausing without a message.
- `game` answers null for a game that doesn't exist, so a page left open on a deleted game changes to "Game not
  found". An `UNAUTHORIZED` answer refetches the session, which sends the player to `/sign-in`.
- The invite goes in the query string, so `signInPathFor`, which keeps path and search, returns to it. After
  joining, the page replaces the address with one that has no secret.
- *Alternative:* the secret in the fragment, which never reaches the server's logs. Rejected: it is lost on the way
  through `/sign-in`, and the API needs it anyway.

### 7. Tests

- Most `lobby.*` scenarios run against `createApp` with an in-memory database, as the accounts' do. Clean-ups run with
  fake `Date` and timers.
- Forms, messages, the hidden tab and the failing server run in browser mode with a fake API.
- End to end, on the production build with two browser contexts: create, copy the link, join, see the other player
  arrive, leave, and `page.addresses#games`.

## Risks / Trade-offs

- **The first migration after accounts go live.** A failed one is undone (`server.migrate-failure`), and this one only
  creates tables. But the image from before it refuses the migrated database (`server.migrate-failure#newer`), so
  going back means restoring a backup. → Copy the database before this release.
- **Strangers can read a game's name.** Only signed-in players can, and there is no way to report one yet. → Accepted:
  chat and blocking are on the roadmap for when strangers do meet here.
- **A leaked invite link can't be replaced.** → Accepted by the human. Players can leave and create another game.
- **An active game can be deleted** 7 days after one of its two players leaves. Nothing is lost today. → `shared-table`
  has to look at this again when a game holds a log, and so does `finished-games`.
- **Polling costs requests:** one every 5 seconds for each visible tab, each a few indexed reads.
- **A name can hold its creator's username** if they typed it, and it stays when they delete their account.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`. It makes `ana@example.com` and `bo@example.com`, both with the password
   `password1234`.
2. Sign in as Ana, choose "Play online" and then "New game", and create a private Triumph! game.
3. Copy the invite link, open it in a private window, sign in as Bo and join.
4. Ana's page shows Bo within a few seconds. Leave from both, and the game is gone.
