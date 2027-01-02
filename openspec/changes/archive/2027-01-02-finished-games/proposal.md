# Proposal

## Why

An online game never ends: it stays in "My games" and counts towards the 20 until someone leaves, and then nothing
says who won. This change gives a game a result and an end, and keeps it where its players can find it.

## What Changes

- **"Finish game…"** on a game's page and in the table's "Game" menu, for any of its players, once two are in it. They
  choose who won, one or several, a draw, or no result. It counts at once for everyone, since players agree by voice.
- **"Concede…"** while exactly two players are in the game: the other one wins, and the result says who conceded.
- **A finished game's table** can be opened and looked at, but not changed.
- **"Reopen game"** clears the result, for any player, at any time. It is how a wrong click is put right.
- **Abandoned games.** A game with two or more players and no change for 90 days is finished as "Abandoned".
- **Past games** at `/games/past`, latest first. They don't count towards the 20 games.
- **Keeping them.** A past game is kept until each of its players has removed it from their games or deleted their
  account, who then shows as "Deleted player".
- **Only its players** see a finished game. Anyone else reads that it is finished, and nothing more.

Leaving an unfinished game still records nothing and frees the seat. The dialog now points to "Concede…".

## Out of scope

- Rounds, turns, activations and a "Next" button: `turns`, which moves up the roadmap to come right after this
  change. It will offer this change's dialog after the last round.
- Working out the winner from the table, scores and points.
- Linking a result to the sides on the table or their armies: accounts and sides are linked in `shared-setup`. Results
  name accounts.
- Teams, and players who drop out while others play on.
- Confirming or disputing a result, statistics, rankings, and notifications.
- Rewatching a past game, and showing it to others: `replays`.
- Finishing a solo game at `/play`, or an online game with one player.

## Capabilities

### New Capabilities

- `game-results`: finishing, conceding, abandoned and reopened online games, and the list of past ones.

### Modified Capabilities

- `game-lobby`: the lists, the limit of 20, invite links and the clean-up are about unfinished games.
- `shared-table`: the "Game" menu has the new items.
- `pages`: the address of the past games, and what the privacy page says about results.

## Impact

- `packages/core`: the schema of a result.
- `packages/server`: a migration, three procedures in the lobby API, a new event for open tables, and a second job in
  the hourly clean-up.
- `packages/app`: the page of past games, the finished game's page, two dialogs used on two pages, and a table that
  can't be changed.
- `docs/roadmap.md`: `turns` comes before `replays`.
