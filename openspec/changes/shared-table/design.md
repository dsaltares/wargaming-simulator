# Design

## Context

Builds on `docs/architecture.md` ("Core", "Server"), on `accounts` and on `game-lobby`. `docs/roadmap.md` (online play,
"Decided") chose tRPC over a WebSocket. Measured with a throwaway spike on 2027-01-01, on localhost with Node 24,
tRPC 11.37, `ws` 8 and `@hono/node-server` 2:

| Question | Found |
|---|---|
| Can tRPC's WebSocket share Hono's port? | Yes, from the server's `upgrade` event, where a foreign `Origin` is refused with 403 |
| Does `tracked()` resume without gaps? | Yes, after cut sockets, a restart and a frozen process: every event once and in order |
| What happens to a mutation in flight when the socket drops? | **The client gets an error although the server applied it**, and isn't told which. Hence `online.once` |
| Is drag traffic affordable (`live-moves`)? | 8 players at 60 Hz: 14% of a core, 99% within 7 ms |
| Is replaying a log slow? | No. 2,000 commands, 60 units, 241 stands: 61 ms, from 210 kB of commands |
| What does a whole state cost? | 42 kB of text, 0.4 to 0.6 ms to encode |

What shapes the client: every caller of `dispatch` uses its result at once (`if (!store.dispatch(…).ok)`), so a shared
store has to answer before the server does.

## Goals / Non-Goals

**Goals:**
- `renderer` and `shell` keep using the game store they have. Only the store behind it changes.
- The rules of the shared history are pure functions in `core`, used by both sides and tested without a network.

**Non-Goals:**
- More than one server process. Live games are in this one's memory.
- Previews of drags. The connection is chosen to carry them later.
- Keeping old versions of commands. `replays` decides what a game from before a rules change can still show.

## Decisions

### 1. The shared history in core (`online.order`, `online.undo`, `online.own`)

`core/src/shared/`:

- `change.ts`: what a browser sends, a discriminated union with an `id` (nanoid) each: `command` (with `command`, and
  for `players.set` also `replaces`, §4), `undo` and `redo` (each with `target`, the `id` of the command it means).
- `step.ts`: what the server sends: `{ seq, change, by, hash }`. `by` is the username then, for the message.
- `shared-history.ts`: `{ base, entries: { id, command }[], step, seq }` with the states, and `applyChange(history,
  change)`, which returns the next history or a refusal: a `CommandErrorCode`, `not-current` (an undo or redo whose
  target isn't next), `already-done` (its target was just undone or redone by someone else, which shows no
  message) or `players-changed`. It reuses `history.ts`'s rules.

Two IDs, for two jobs: the browser's random `id` recognises a resend, and the server's ordered `seq` is the place in
the log and where a browser resumes.

- *Alternatives:* ordered IDs made by the browsers (two would choose the same one); "undo the last step" without a
  target (two presses at once would undo two steps); CRDTs or operational transforms (the commands have rules, such
  as no overlaps, that a merge can break; a server that orders them is simpler).

### 2. The hash (`online.hash`)

`core/src/shared/state-hash.ts`: a synchronous 53-bit hash (cyrb53), as 14 hexadecimal digits, of `encodeJson` of the
state. About twenty lines, pinned by known values in its tests.

- It finds mistakes and version differences, not attacks: the server never trusts a browser's hash, and isn't sent any.
- *Alternatives:* SHA-256 through WebCrypto (asynchronous, which `dispatch` can't wait for); a package (`core` may only
  import `zod` and `nanoid`); sending the whole state with each step (42 kB instead of about 200 bytes).

### 3. Storage (`online.persist`, `online.log`, `online.rules-change`)

`migrations/003-game-tables.ts`, with a `down`. It only creates tables:

- `gameTables`: `gameId` (primary key, cascade), `baseState` and `baseSeq`, where the undoable history starts, and
  `state`, `stateHash` and `seq`, the current ones.
- `gameSteps`: `gameId` and `seq` (primary key, cascade), `changeId` (unique with `gameId`), `change` (JSON),
  `userId` (null on delete), `acceptedAt`, `hash`.

One transaction inserts the step and updates `state`. Only then is the step sent. JSON goes through core's codec.

**Opening a game:** decode `baseState`, take the steps after `baseSeq`, work out from the undos and redos which commands
count, and replay those. If the hash equals `stateHash`, that is the history. If not, or if something can't be decoded or
applied, `state` becomes the new `baseState` and `seq` the new `baseSeq`, and one line is logged. If even `state` can't be
decoded, the table fails to open and the error is logged: a change of `GameStateSchema` has to keep reading old states,
as it already does for saved files.

Keeping the state doesn't replace the replay, which undo needs, and a replay is fast enough.

- *Alternatives:* versioned commands (every change to `core` would have to keep the old behaviour for ever); a state
  with every step (80 MB for 2,000); snapshots every N steps (more code than one column, and the last steps would still
  depend on a replay).

### 4. Live games on the server

`server/src/table/`:

- `live-games.ts`: a map of open games, loaded when the first connection arrives and dropped after the last goes. Each
  has a queue, so that its changes run one at a time: look the `changeId` up, check access, `applyChange`, store, send.
- `new-table.ts` makes the first state when a table is first opened, inside the same queue (`online.start`). That also
  covers games from before this change.
- `players.set` carries `replaces`, the hash of the players shown to its sender, and is refused when the game's
  differ. The dialog also compares the players at "Save" with those it opened on (`online.players`).
- `lobby.ts`'s join and leave, and `account.delete`, tell `live-games.ts` after their transaction, which updates the list
  of players and closes the connections of whoever left. The clean-up does so for deleted games.

**New games in core.** The server can't import `app`'s packs. `logic/table-setup.ts` (which only imports `core`) and
`newGameFor` move to `core`, and each pack's `newGame` joins `GAME_CATALOGUE`. Behaviour at `/play` doesn't change.

- *Alternative:* the first browser sends the new game. Rejected: two could arrive at once, and the server would
  have to trust a whole state.

### 5. The connection (`online.access`, `online.reconnect`, `online.disconnected`)

- `ws` with `noServer: true` and `maxPayload` of 1 MB, and tRPC's `applyWSSHandler`, at `/api/live`. The `upgrade`
  handler checks `Origin` itself, since the middleware on `/api/*` lets every GET through. The same `appRouter` gains a
  `table` router, and the HTTP adapter refuses its procedures. `router.ts` still imports nothing from Node.
- `table.follow({ gameId, lastEventId? })` is a subscription. It starts listening, then sends either the whole game
  (`base`, the commands that count, `step`, `seq`, `hash`) or, with `lastEventId`, the steps after it, and then live
  ones and the list of players. Steps are `tracked` with `seq`.
- `table.send({ gameId, changes })` answers for each change with `accepted` and its `seq`, or `refused` and why. A
  browser has **one `send` in flight**, holding everything waiting, which keeps its order. Each change is decoded by
  itself, so an invalid one doesn't refuse the rest. After a reconnection it sends the unanswered ones again.
- The session, the username and the seat are checked on connecting, with every `send`, and once a minute for open
  connections.
- Both sides ping every 10 seconds and give up 5 seconds after an unanswered one. This also keeps the connection
  from being idle: Cloudflare closes idle WebSockets, and may cut any of them for maintenance
  (https://developers.cloudflare.com/network/websockets/). Retries wait 0.5, 1, 2, 4 and then 8 seconds.
- On SIGTERM the server closes the WebSockets before `server.close`, which would otherwise wait for them.
- `vite.config.ts` proxies `/api` with `ws: true`.
- *Alternatives:* server-sent events plus HTTP posts (works, but `live-moves` needs cheap messages upwards);
  `@hono/node-server`'s `upgradeWebSocket` (tRPC's adapter wants the `ws` server itself); Socket.IO (a second protocol
  next to tRPC).

### 6. The shared store in the app (`online.own`, `online.interrupt`, `online.dice`)

- `logic/shared-game.ts`, pure: `{ confirmed, pending, connection }`. What is shown is `confirmed` with the pending
  changes applied on top, skipping any that fail. A step from the server moves `confirmed` on and removes the pending change
  with its ID; a refusal removes it and may give a message.
- `shell/shared-store.ts` implements `AppStore` over it. `dispatch` applies to what is shown and returns at once. While
  disconnected it returns a new app-side failure without applying anything, so every caller is covered in one place.
  `AppStore` gains `canChange()`, which the drag, turn and key edges and "Undo" and "Redo" read.
- `onApplied` fires for one's own commands on `dispatch` and for others' when they arrive, never for a confirmation or
  for a catch-up. The dice follow it already. A change to the store that isn't a roll must no longer stop a tumble, now
  that others can move things meanwhile.
- The store reports which entities another player's step changed, by comparing the two states' stands, terrain and loose
  tokens by reference. The drag and turn controllers cancel when theirs are among them.
- The hash is compared with `confirmed`, never with what is shown. Two changes made at once are shown in a different order
  on each screen for a moment, and even independent ones can then differ as text (two added units are listed in the
  order they were added). Once both are confirmed, every browser has applied them in the server's order.
- After a hash that differs, it follows again without `lastEventId`. After a second one in a row, it is out of date.

### 7. The page

- `pages/shared-table-page.tsx`, lazy like `play-page.tsx`, at `/games/:id/table` inside `UsernameRequired` and
  `SignedInOnly`. It asks `lobby.game` first, to send visitors to the game's page, and then connects. The WebSocket
  client is made here, so other pages don't load or open it.
- It renders the same `App` with the shared store, no `autosave`, and `online`, which hides the two items of the "Game"
  menu and adds "Game page", the list of players (bottom left; the "Deployment" card is top left) and the
  message about the connection.

### 8. Tests

- `core`: the shared history, including a seeded random test in which three simulated browsers send changes through a
  simulated server with delays, drops and resends, and all end with the same hash.
- `server`: most `online.*` scenarios, with real WebSockets against `createApp` on a free port and a temporary
  database. Timers for pings come in through options, so that no test waits 30 seconds.
- `app`: `shared-game.ts` in unit tests, with a fake connection; a browser test for each wiring.
- End to end, on the production build, with two browser contexts: a move, an undo, dice, a restart of the server,
  leaving, and `page.addresses#shared-table`.

## Risks / Trade-offs

- **A change made just before a tab is closed can be lost**, if it never reached the server. → Accepted: it is a
  fraction of a second, and the others never saw it.
- **A silent drop is noticed only after up to 15 seconds.** Changes made meanwhile show as done and are sent later; one
  may be taken back. → Accepted: pinging more often costs more than it gives.
- **After an update, open pages have old code.** → Most steps give the same hash and go on working; otherwise the page
  asks to be reloaded.
- **A state written with each step** is 42 kB of writing for each move. → Fine for one SQLite file at human speed.
  The write-ahead log absorbs it.
- **Nothing limits how many steps a game has**, so a signed-in player could fill the disk with a script. → Accepted
  while accounts are few. A limit belongs with the load test on the roadmap.
- **Anyone at the table can undo everything.** → Decided in the roadmap. The log keeps undone commands.
- **The migration** only creates tables, and production has no data worth a copy today. `yarn migrate:down` undoes it.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`. It makes `ana@example.com` and `bo@example.com`, both with the password
   `password1234`.
2. Sign in as Ana, choose "Play online", create a Triumph! game, and click "Open table".
3. On the game's page, copy the invite link. Open it in a private window, sign in as Bo, join, and open the table.
4. Add and move units in one window, roll dice, and undo from the other. Both show the same.
5. Stop `yarn dev` and start it again: both tables say they are reconnecting, and then go on where they were.
