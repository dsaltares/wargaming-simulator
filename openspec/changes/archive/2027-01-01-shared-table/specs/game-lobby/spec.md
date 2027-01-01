## MODIFIED Requirements

### Requirement: [lobby.game-page] A game's page
`/games/<id>` SHALL show the game's name, its pack's name, "Public" or "Private", how many of its seats are taken, and
its players' usernames in the order they joined. To its players it also shows "Open table" (`online.open`), "Leave", and
"Copy invite link" while a seat is free. Without such a game it reads "Game not found", with a link to `/games`.

#### Scenario: [lobby.game-page#player] For a player in it
- **GIVEN** `Ana`'s Triumph! game, with a free seat
- **WHEN** `Ana` opens its page, and `Bo` then joins and `Ana` reloads it
- **THEN** it first showed "Leave", "Copy invite link" and "Open table", and then `Ana`, `Bo`,
  "2 of 2 players", "Open table" and "Leave", without "Copy invite link"

#### Scenario: [lobby.game-page#missing] No such game
- **WHEN** a signed-in player opens `/games/nope` and clicks the link
- **THEN** the page read "Game not found", and then `/games` is shown

### Requirement: [lobby.clean-up] Games nobody joins are deleted
At the start of every hour (UTC) the server SHALL delete each game that has had a single player for 7 days or more,
or for 90 days or more if its table has ever been changed, counted from when it was created or, if later, when its
last other player left. Its table goes with it. A clean-up that fails is logged, and the next one runs as usual.

#### Scenario: [lobby.clean-up#alone] Seven days alone
- **GIVEN** a game that `Ana` created on 1 January at 10:30 UTC and nobody joined
- **WHEN** the clean-ups of 8 January at 10:00 and at 11:00 run
- **THEN** the game exists after the first and is gone after the second, and its page reads "Game not found"

#### Scenario: [lobby.clean-up#left] The other player left
- **GIVEN** a game created on 1 January, which `Bo` joined on 2 January and left on 10 January at 10:30 UTC
- **WHEN** the clean-ups run every hour
- **THEN** the game exists on 17 January at 10:45 UTC and is gone at 11:15

#### Scenario: [lobby.clean-up#together] Two players
- **GIVEN** a Generic game for 4, in which `Ana` and `Bo` have been for 30 days
- **WHEN** a clean-up runs
- **THEN** the game still exists

#### Scenario: [lobby.clean-up#failure] One that fails
- **GIVEN** a game that is due, and a database that refuses the clean-up of 11:00
- **WHEN** 11:00 and 12:00 pass, with the database working again before 12:00
- **THEN** the server logged the failure and kept answering, and the game is gone after 12:00

#### Scenario: [lobby.clean-up#played] A game that was played
- **GIVEN** a game with one step on its table, which `Bo` left on 10 January at 10:30 UTC, leaving `Ana` alone
- **WHEN** the clean-ups run every hour
- **THEN** the game exists on 10 April at 10:15 UTC, and it, its table and its log are gone at 11:15
