# Server (`packages/server`)

What you can't see from one file: constraints, traps and where the decisions are. Names after
"Designs" are changes in `openspec/changes/archive/*-<name>/design.md`, which also hold the
alternatives that were rejected.

## API

Designs: accounts, game-lobby.

- `createApp` takes its dependencies (`db`, `auth`, …) as arguments. Tests give it an in-memory
  database, collected emails and a fake clock.
- `trpc/router.ts` imports nothing from Node, directly or through another file, because the app
  imports its type. What needs Node, such as hashing, comes in through `TrpcContext`.
- Schemas that the app's forms and the API share are in `core` (`model/lobby.ts`, `username.ts`).
- The tRPC handler reads the session with `disableRefresh`: it couldn't send the new cookie.
- Requests that change something are refused from another origin, over HTTP and on the WebSocket's
  `upgrade`, which checks it separately.

## Database

Designs: accounts, game-lobby, shared-table.

- SQLite runs transactions one after another, so a check and its write in one transaction are
  safe. Keep slow work such as scrypt outside: it would hold up every request.
- `migrator.ts` runs each migration in its own transaction, because Kysely doesn't undo a failed
  one on SQLite. New migrations are added to its list by hand. A `down` restores exactly the
  schema from before its `up`.
- Deleting an account leaves its games first, in the same transaction. The cascade alone would
  leave games without players.

## Accounts

Designs: accounts, google-sign-in.

- Nothing may tell whether an address has an account: not the answer, nor how long it takes.
  Requests don't wait for their emails (`background-tasks.ts`).
- Only confirmed addresses count. Connecting Google to an account whose address was never confirmed
  removes its password first, since someone else may have set it.
- We keep no name, picture or token from Google. `users.name` is always empty, and the username is
  our own column.
- `auth/google.ts` switches off the Better Auth defaults that the specs don't allow. Check it when
  upgrading Better Auth.
- Limits are on in production only and in memory, so they restart with the server. Behind a proxy
  they need `IP_ADDRESS_HEADERS`.
- Sending an email returns a result and never throws.

## Shared tables

Designs: shared-table, game-lobby, finished-games, live-moves.

- One process holds the live games, so the server can't run as several copies.
- Each game has a queue: check the seat, look up the change's ID, apply, store, and only then send.
- Whatever changes who plays in a game calls `playersChanged` after its transaction, which closes
  the connections of whoever left.
- Whatever changes a game's result runs inside `changeResult`, in the game's queue. Otherwise a move
  could land after the finish, and open tables wouldn't hear of it.
- Opening a game replays its log and compares the hash. If that fails, the kept state becomes the
  new start and the undo steps are lost, so `GameStateSchema` has to keep reading old states.
- A dropped socket makes a `send` fail even if the server applied it. The change's ID makes sending
  it again safe.
- Previews (`table.preview`) skip the queue and the database: being a follower is the check, and
  `LiveGame.result` says whether the game is finished. `ctx.live` identifies the connection.
- tRPC sends to a socket without looking at its buffer. So each feed asks `ctx.live.isBehind()` and, while it is,
  keeps only the latest preview of each `from`; nothing else ever waits.

## Releases

Designs: homelab-release.

- The release builds the commit that CI tested (`workflow_run.head_sha`), not `github.sha`, which
  may be newer.
- `deploy.sh` arrives on the host's standard input, so all of it is in functions called on its last
  line, and Docker reads `/dev/null`. It keeps to Bash 3.2, because a test runs it on macOS.
- No copy of the database is made before a release. The container's settings, tunnel and backups
  are in the private `dsaltares/homelab` repository.

## Tests

- Tests that start the server give it a temporary `DATABASE_URL`, never `.data/`. None reaches
  Google: `test/support/fake-google.ts` stands in for it.
