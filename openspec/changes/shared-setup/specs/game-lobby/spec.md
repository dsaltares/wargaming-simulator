# Spec Delta

## MODIFIED Requirements

### Requirement: [lobby.game-page] A game's page
`/games/<id>` SHALL show an unfinished game's name, its pack's name, "Public" or "Private", how many of its seats are
taken, and its players' usernames in the order they joined. To its players it also shows "Open table" (`online.open`) unless
it is in its room (`room.table`), "Leave", and "Copy invite link" while a seat is free. Without such a game it reads "Game not found", with a link to
`/games`. For a finished one see `result.page`.

#### Scenario: [lobby.game-page#player] For a player in it
- **GIVEN** `Ana`'s Generic game for 2, with a free seat
- **WHEN** `Ana` opens its page, and `Bo` then joins and `Ana` reloads it
- **THEN** it first showed "Leave", "Copy invite link" and "Open table", and then `Ana`, `Bo`,
  "2 of 2 players", "Open table" and "Leave", without "Copy invite link"

#### Scenario: [lobby.game-page#missing] No such game
- **WHEN** a signed-in player opens `/games/nope` and clicks the link
- **THEN** the page read "Game not found", and then `/games` is shown
