# Proposal

## Why

Players can create and join an online game, but there is no table in it. This change puts one there: everyone in a
game sees every command as it is applied, and a game can go on another day.

## What Changes

- **"Open table"** on a game's page, for its players, as soon as the game exists. It starts as a new game of its pack.
- **One shared history.** The server puts commands, undos and redos in order, checks them, stores them with who did
  them, and sends them to everyone at the table. Anyone can move anything and undo anything.
- **Your own changes show at once.** If someone else's came first and yours no longer fits, yours is taken back with a
  message.
- **IDs and hashes.** Each change has the sender's ID, so a resend never applies twice, and the server's number, its
  place in the log. Each comes with a hash of the resulting table, so a browser that shows something else finds out.
- **Who is connected**, in a corner of the table.
- **Lost connections.** The table can be looked at and measured but not changed until it reconnects by itself, and
  then it catches up. A restart of the server loses nothing.
- **Updates to the rules.** If an old game would replay differently after an update, it goes on exactly as it
  was left, but can't be undone past that point.
- **Cleaning up.** A game left with one player is kept for 90 days, instead of 7, once its table has been changed.

Solo play at `/play` doesn't change.

## Out of scope

- Dice drawn by the server: `server-dice`. Here the roller's browser still draws them.
- Seeing drags while they happen, a camera behind one's own edge, and pings: `live-moves`.
- Linking accounts to the sides on the table, and a wizard both follow: `shared-setup`. Until then the sides are
  "Player 1" and "Player 2", which anyone can rename, and one player drives the Triumph! wizard.
- Showing the log and who did what: it is only stored. `finished-games` and `replays` use it.
- Loading a saved game into an online one, spectators, chat, and stopping a player from moving another's units.
- Changing the table while disconnected.

## Capabilities

### New Capabilities

- `shared-table`: the table of an online game: opening it, its shared history, conflicts, connections, who is there,
  and how it is stored.

### Modified Capabilities

- `game-lobby`: "Open table" on a game's page, and when a game with one player is deleted.
- `pages`: the table's address, its lack of a header, and what the privacy page says about games.

## Impact

- `packages/core`: the shared history's rules, a hash of the state, and the new game of each pack, which move here
  from `app`.
- `packages/server`: a migration, and a WebSocket next to the HTTP API (new dependency: `ws`).
- `packages/app`: a page for the table, and a game store that follows the server.
