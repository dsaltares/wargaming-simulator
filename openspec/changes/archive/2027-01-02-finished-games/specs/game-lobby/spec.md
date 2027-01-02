# Spec Delta

## MODIFIED Requirements

### Requirement: [lobby.open-games] The list of open games
"Open games" on `/games` SHALL list the unfinished games that have a free seat and that the player isn't in, newest
first, at most 100. Each row shows the game's name, its pack's name, its players' usernames in the order they joined
and how many of its seats are taken, with a lock labelled "Private" if it is, and links to the game's page. With none,
it reads "No open games. Create one and invite a friend."

#### Scenario: [lobby.open-games#rows] What is listed
- **GIVEN** `Ana` created, in this order, a public Generic game for 3 called "Skirmish", which `Bo` joined, a private
  Triumph! game called "Duel", and a Triumph! game called "Full", which `Bo` joined
- **WHEN** `Cy` opens `/games`
- **THEN** "Open games" holds two rows: "Duel" with "Triumph!", `Ana`, "1 of 2 players" and the lock, and then
  "Skirmish" with "Generic", `Ana`, `Bo`, "2 of 3 players" and no lock

#### Scenario: [lobby.open-games#reopened] A seat comes free
- **GIVEN** the full game "Full" of `Ana` and `Bo`
- **WHEN** `Bo` leaves it, and `Cy` opens `/games`
- **THEN** "Full" is under "Open games" with "1 of 2 players"

#### Scenario: [lobby.open-games#empty] None
- **GIVEN** the only game is one that `Ana` is in
- **WHEN** `Ana` opens `/games`
- **THEN** "Open games" reads "No open games. Create one and invite a friend."

#### Scenario: [lobby.open-games#most] More than a hundred
- **GIVEN** 101 open games that `Cy` isn't in
- **WHEN** `Cy` opens `/games`
- **THEN** "Open games" holds 100 rows, and the oldest game isn't one of them

### Requirement: [lobby.my-games] My games
"My games" on `/games`, above "Open games", SHALL list every unfinished game the player is in, full or not, the one
they joined last first, with the same details and link. Finished ones are in `past.list`. With none, it reads "You
aren't in any games yet."

#### Scenario: [lobby.my-games#order] Created and joined
- **GIVEN** `Ana` created "Duel", and then joined `Bo`'s game "Skirmish", which is now full
- **WHEN** `Ana` opens `/games`
- **THEN** "My games" lists "Skirmish" and then "Duel", and neither is under "Open games"

#### Scenario: [lobby.my-games#empty] None yet
- **WHEN** a player who is in no game opens `/games`
- **THEN** "My games" reads "You aren't in any games yet."

#### Scenario: [lobby.my-games#finished] A finished game
- **GIVEN** `Ana` and `Bo` are in "Duel" and "Skirmish"
- **WHEN** `Bo` finishes "Duel", and `Ana` opens `/games`
- **THEN** "My games" lists only "Skirmish", and "Duel" isn't under "Open games"

### Requirement: [lobby.game-page] A game's page
`/games/<id>` SHALL show an unfinished game's name, its pack's name, "Public" or "Private", how many of its seats are
taken, and its players' usernames in the order they joined. To its players it also shows "Open table" (`online.open`),
"Leave", and "Copy invite link" while a seat is free. Without such a game it reads "Game not found", with a link to
`/games`. For a finished one see `result.page`.

#### Scenario: [lobby.game-page#player] For a player in it
- **GIVEN** `Ana`'s Triumph! game, with a free seat
- **WHEN** `Ana` opens its page, and `Bo` then joins and `Ana` reloads it
- **THEN** it first showed "Leave", "Copy invite link" and "Open table", and then `Ana`, `Bo`,
  "2 of 2 players", "Open table" and "Leave", without "Copy invite link"

#### Scenario: [lobby.game-page#missing] No such game
- **WHEN** a signed-in player opens `/games/nope` and clicks the link
- **THEN** the page read "Game not found", and then `/games` is shown

### Requirement: [lobby.invite] Invite links
"Copy invite link" SHALL copy the game's one invite link, `/games/<id>?invite=<secret>` at the app's address, and read
"Copied". Every player of the game gets the same link, and it works while the game is unfinished and has a free seat.
Through it a private game's page asks for no password. With a wrong secret, the page is as without one.

#### Scenario: [lobby.invite#private] Into a private game
- **GIVEN** the link that `Ana` copied from their private game
- **WHEN** `Bo` opens it and clicks "Join"
- **THEN** no password was asked for, `Bo` is in the game, and the address no longer holds the secret

#### Scenario: [lobby.invite#sign-in] Signed out
- **GIVEN** a signed-out browser
- **WHEN** the link is opened and `Bo` signs in
- **THEN** the game's page is shown with "Join" and no password field

#### Scenario: [lobby.invite#wrong] An altered link
- **WHEN** `Bo` opens the link with its last character changed, and the server is asked to add them with that secret
- **THEN** the page asks for the password, and the server refuses

#### Scenario: [lobby.invite#same] The same for everyone
- **GIVEN** a Generic game for 3 with `Ana` and `Bo`
- **WHEN** both copy the invite link
- **THEN** the two links are equal, and hold a secret of at least 21 characters

### Requirement: [lobby.limit] Twenty games at once
A player SHALL be in at most 20 unfinished games at once, created and joined together. Creating or joining another
shows "You can be in 20 games at once. Finish or leave one first." and does nothing else.

#### Scenario: [lobby.limit#reached] The twenty-first
- **GIVEN** `Ana` is in 19 games
- **WHEN** they create a game, then try to create another and to join `Bo`'s, and then leave one and join `Bo`'s
- **THEN** the first is created, the next two show the message and change nothing, and the last puts them in
  `Bo`'s game

#### Scenario: [lobby.limit#finished] Finished games don't count
- **GIVEN** `Ana` is in 20 unfinished games and 3 finished ones
- **WHEN** one of the 20 is finished, and they create a game and then try another
- **THEN** the first is created, and the second shows the message

### Requirement: [lobby.clean-up] Games nobody joins are deleted
At the start of every hour (UTC) the server SHALL delete each unfinished game that has had a single player for 7 days
or more, or for 90 days or more if its table has ever been changed, counted from when it was created or, if later,
when its last other player left or it was reopened (`result.reopen`). Its table goes with it. A clean-up that fails is
logged, and the next one runs as usual.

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

#### Scenario: [lobby.clean-up#reopened] Reopened long after
- **GIVEN** a finished game with steps, which `Bo` removed from their games on 1 January and `Ana` reopened on 1 May at
  10:30 UTC
- **WHEN** the clean-ups run every hour
- **THEN** the game exists on 30 July at 10:15 UTC, and is gone at 11:15
