# Proposal

## Why

Accounts let the server know who is playing, but two players still can't meet. This change lets a player
create an online game, find or be invited to one, and see who is in it. `shared-table` then puts a table in it.

## What Changes

- **Creating a game.** Choose Generic or Triumph!, a name if you like, public or private with a password, and for
  Generic how many players, from 2 to 8.
- **A games page** with "My games" and "Open games". Open means it has a free seat. Private games are listed with a
  lock.
- **Joining** from the list, with the password if the game is private, or through an invite link that needs none.
- **A page for each game** with its players, the invite link and "Leave". It says that playing together isn't
  available yet.
- **No host.** The creator is only the first player. A game lasts while anyone is in it.
- **Cleaning up.** A game with a single player is deleted after 7 days.
- **"Play online"** on the home page.

A player can be in at most 20 games at once. Solo play still needs no account.

## Out of scope

- Playing: the shared table, connections and presence come with `shared-table`. Factions, lists and saying "ready"
  come with `shared-setup`.
- Finished games and the list of old ones: `finished-games`. No game can finish yet, so every game counts towards
  the 20; from then on, finished ones won't.
- Removing another player, replacing an invite link, and changing a game's name, seats or password.
- "Deleted player": here, deleting an account leaves its games. `shared-table` adds it with the log of who did what.
- Keeping an invite through sign-up: a new player opens the link again once they have a username. Signing in does
  come back to it.
- Notifications, chat, spectators, blocking players, and searching or filtering the list.

## Capabilities

### New Capabilities

- `game-lobby`: creating, listing, joining and leaving online games, invite links, and cleaning up.

### Modified Capabilities

- `pages`: the addresses of the games pages, "Play online" on the home page, and what the privacy page says about
  games.

## Impact

- `packages/server`: two tables, a lobby API, and the first scheduled job (`node-cron`).
- `packages/app`: three pages. The table at `/play` doesn't change.
- `packages/core`: the packs' names and player limits move here, so that the server can check them too. Saved games
  don't change.
