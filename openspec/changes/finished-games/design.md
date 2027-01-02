# Design

## Context

Builds on `docs/architecture.md` ("Server": lobby and shared tables; "App": shared tables in the app). What shapes it:

- `gamePlayers` is who is in a game *now*: a row goes when a player leaves or deletes their account. A result has to
  name them afterwards.
- A game's changes run one at a time in its queue in `live-games.ts`. Joining and leaving don't use the queue for
  their writes, only to tell the followers afterwards.
- `AppStore.canChange()` already stops drags, turns, keys, undo and redo while disconnected.
- SQLite can't drop a column that has a foreign key, and every migration needs a `down`.

## Goals / Non-Goals

**Goals:**
- No step is ever stored after the result, without locking anything new.
- `turns` can open the same dialog, and `replays` finds the log as it is today.

**Non-Goals:**
- The result isn't a command or a step. It isn't in `GameState`, in saved files or in undo.

## Decisions

### 1. Storage (`result.finish`, `result.remove`, `result.deleted-player`)

`migrations/005-game-results.ts`, with a `down`:

- `gameResults`: `gameId` (primary key, cascade), `outcome` (`won`, `drawn`, `none` or `abandoned`), `finishedAt`,
  `finishedBy` (null on delete; also null when abandoned). Index on `finishedAt`.
- `gameResultPlayers`: `gameId` and `position` (primary key, cascade), `userId` (null on delete), `won`, `conceded`. A
  copy of the players, in the order they joined, made when the game finishes.
- `games.reopenedAt`, a plain text column, for `result.abandoned`.

A game is finished when it has a `gameResults` row; reopening deletes the row and the copy. `gamePlayers` still says
who may see the game, so **removing a past game is leaving it**: `leaveGameIn` is unchanged, deletes the game after
the last player, and covers deleting an account. It also sets `aloneSince`, so reopening a game with one player sets
that to now; otherwise the next clean-up could delete it (`lobby.clean-up#reopened`). A `userId` of null reads
"Deleted player". No username is stored.

- *Alternatives:* columns on `games` (`finishedBy` needs a foreign key, which `down` couldn't drop); keeping
  `gamePlayers` rows with a "removed" mark (every query of who is in a game would have to remember it); a `game.finish`
  command in the log (undo would undo it, and saved files and `/play` would know about accounts).

### 2. The result in core (`result.server`, `result.choices`, `result.text`)

`core/src/model/game-result.ts`:

- `FinishInputSchema`: `{ id, players, result }`. `players` are the usernames that the dialog showed, in order, and
  `result` is `{ type: "won", winners }`, `{ type: "drawn" }`, `{ type: "none" }` or `{ type: "conceded" }`. Winners are
  usernames. There is no "abandoned" for a browser to send.
- `GameResult`, what the server sends: `outcome`, `players: { username | null, won, conceded }[]`, `finishedBy` and
  `finishedAt`.
- `resultError(players, result)`: the rule about winners and conceding, used by the dialog and the server.

`app/src/logic/result-text.ts` turns a `GameResult` into words, for the page, the list, the table and its message.

- *Alternative:* account IDs for the winners. Browsers aren't sent any today, and usernames are unique.

### 3. Finishing in the game's queue (`result.live`, `result.table`)

`lobby/results.ts` has `finishGame`, `reopenGame`, `abandonGame` and `listPastGames`. The first three are each one
transaction that checks everything again, including that `players` still matches.

`LiveGames` gains `changeResult(gameId, run)`: it runs `run` in the game's queue and then sends the new result to
every follower. `applyIn` checks, in the same queue and **after** looking up the change's ID, whether the game is
finished, and refuses with `finished`. So a resend of an accepted change is still answered as before (`online.once`),
and nothing can be stored after the result. The queue only loads the table when a step or a follower needs it, so
finishing a game nobody has open is cheap.

`table.follow` gains an event `{ type: "result", result: GameResult | null, by: string | null }`, sent at the start
and after each change, in order with the steps. `by` is who just finished or reopened the game, and is null at the
start and for an abandoned game, so a table that opens or reconnects shows the state without the message. A page from
before the update ignores the event; the server refuses its changes all the same.

- *Alternatives:* the table asks `lobby.game` every few seconds (slower than 1 second, and a second source of truth);
  closing the connections of a finished game (a reopened one would need a reload).

### 4. API (`result.server`, `past.list`, `result.private`)

In the `lobby` router, over HTTP like the rest:

- `finish` and `reopen` answer with what happened, like `join`: `finished`, `players-changed`, `already-finished`,
  `invalid`, `not-a-player`; and `reopened`, `too-many-games`, `not-finished`, `not-a-player`. Reopening a game that
  is no longer finished shows it as it is.
- `past({ cursor })`: 50 rows and the next cursor, which is the last row's `finishedAt` and ID. The app uses
  `useInfiniteQuery`, without asking again every 5 seconds. Offsets were rejected: a game finished in between would
  show a row twice.
- `game` answers a visitor to a finished game with `{ role: "visitor", finished: true }` and nothing else, and a
  player with the result. `join` can answer `finished`: checked before the password, and again in its transaction.
- `isInTooManyGames`, `myGameRows`, `openGameRows` and `deleteLonelyGames` leave out games with a result.

### 5. Abandoned games (`result.abandoned`)

`clean-up.ts` runs a second task in the same hourly job, caught and logged apart from the first. It selects the due
games: no result, two or more players, and the latest of `createdAt`, `reopenedAt`, the last `joinedAt` and the
`acceptedAt` of the step with the highest `seq` is 90 days old. Each then goes through `changeResult`, where
`abandonGame` checks it again.

- *Alternative:* a `lastActiveAt` column on `games`, written with every step. One more write per move, and existing
  games would need it filled in.

### 6. In the app

- `SharedGame` gains `result`. `canChange()` is `connected` and no result, and `dispatch` answers `cannot-change` as
  it does while disconnected. So `result.table` needs no change in `renderer`. The line about the connection
  (`connection-status.tsx`) shows the finished text while connected; "Reconnecting…" and "out of date" come before it.
- The new refusal `finished` maps to the message of `online.own`, like `no-access`.
- `pages/finish-game-dialog.tsx` and `pages/concede-dialog.tsx` are used by the game's page and by
  `shared-table-page.tsx`, which renders them beside `App`. `App`'s `online` prop gains `onFinish` and `onConcede`,
  each absent when its item isn't shown, so `shell` doesn't import `pages`. They take the players when they open and
  keep them, and the server compares.
- `pages/past-games-page.tsx` at `/games/past`; the router prefers it to `/games/:id`, and IDs have 21 characters.
- Dates: `Intl.DateTimeFormat("en-GB", { dateStyle: "long" })`. No library.

### 7. Tests

- `core` and `app/src/logic`: who can win, the texts, the store with a result.
- `server`: most scenarios, with the clock and database helpers of the lobby's tests. `result.live#order` sends a change
  and a result together, many times, and checks that no step is later than the result.
- Browser tests for the dialogs, the two pages and the menu, one per wiring.
- End to end: two browsers finish a game at the table, reopen it and concede; and `page.addresses#past-games`.

## Risks / Trade-offs

- **Anyone in a game can record a false result or reopen it again and again.** → Accepted: players agree by voice, as
  the roadmap decided for moves. The page says who finished it.
- **Finished games are kept without a limit,** and a log is a few hundred kB. → Accepted while accounts are few. Like
  the number of steps, it belongs with the load test on the roadmap.
- **An open page from before the update** doesn't show that a game is finished; its changes are taken back. → It goes
  with a reload.
- **The migration** creates two tables and adds a column. `yarn migrate:down` drops them, and finished games are then
  unfinished again, without their results.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`. It makes `ana@example.com` and `bo@example.com`, both with the password
   `password1234`.
2. Sign in as Ana, create a Triumph! game, copy the invite link, and open the table.
3. In a private window, sign in as Bo through the link, join, and open the table.
4. As Ana, choose "Game", "Finish game…", "Bo won", "Finish". Bo sees it at once, and neither can move anything.
5. Open "Game page", click "Reopen game", and move something again. Then, as Bo, choose "Concede…".
6. Open "Play online" and "Past games": the game is there, with "Ana won, Bo conceded".
