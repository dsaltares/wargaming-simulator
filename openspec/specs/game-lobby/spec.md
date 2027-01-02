# game-lobby Specification

## Purpose

Where players meet: creating an online game, finding one or being invited to it, joining and leaving. Here "a game"
is an online game, stored by the server, and its players are the accounts that have joined it.

## Requirements

### Requirement: [lobby.access] Only players with an account
The games pages SHALL need an account (`account.return`) and a username (`account.username-choose`), and the server
SHALL refuse every request about games without both. It never sends anyone a game's password or another player's
email address, and sends a game's invite link only to its players.

#### Scenario: [lobby.access#signed-out] Signed out
- **GIVEN** a signed-out browser
- **WHEN** `/games` is opened and the player `Ana` signs in
- **THEN** the browser showed `/sign-in?next=%2Fgames`, and then `/games`

#### Scenario: [lobby.access#server] Requests without an account or a username
- **WHEN** the server is asked to list, show, create, join and leave a game, first without a session and then by a
  player without a username
- **THEN** it refuses all ten requests, and no game is created or changed

#### Scenario: [lobby.access#secrets] What a stranger receives
- **GIVEN** a private game of `Ana`, `ana@example.com`, with the password `swordfish`
- **WHEN** `Bo`, who isn't in it, opens `/games` and the game's page
- **THEN** nothing the server sent holds `swordfish`, `ana@example.com` or the game's invite link

### Requirement: [lobby.create] Creating a game
"New game" on `/games` SHALL open `/games/new`, titled "New online game", with a "Game" list of the packs
(`pack.list`), "Name", "Players" and the choice "Public" or "Private". It starts at Generic, 2 players and Public.
"Create game" creates the game with the creator as its first player and opens its page.

#### Scenario: [lobby.create#public] A public Triumph! game
- **GIVEN** the player `Ana` at `/games/new`
- **WHEN** they choose "Triumph!", enter the name `Friday battle` and click "Create game"
- **THEN** the page of a new game is shown, reading "Friday battle", "Triumph!", "Public" and "1 of 2 players", with
  `Ana` as its only player

#### Scenario: [lobby.create#defaults] Nothing changed
- **WHEN** `/games/new` is opened and "Create game" is clicked
- **THEN** the new game is a public Generic game with "1 of 2 players"

### Requirement: [lobby.create-players] How many players
"Players" SHALL offer 2 to 8 for a Generic game. For a Triumph! game the field is hidden and the game is for 2. The
server refuses any other number.

#### Scenario: [lobby.create-players#generic] Four players
- **WHEN** "Players" is opened for a Generic game, 4 is chosen and the game is created
- **THEN** the list offered 2, 3, 4, 5, 6, 7 and 8, and the game's page reads "1 of 4 players"

#### Scenario: [lobby.create-players#triumph] Always two
- **GIVEN** `/games/new` with Generic and 4 players chosen
- **WHEN** "Triumph!" is chosen and the game is created
- **THEN** there was no "Players" field, and the game's page reads "1 of 2 players"

#### Scenario: [lobby.create-players#server] Numbers the server refuses
- **WHEN** the server is asked for a Generic game for 1 player, a Generic game for 9 and a Triumph! game for 3
- **THEN** it refuses each, and no game is created

### Requirement: [lobby.name] A game's name
A name SHALL be trimmed and have at most 40 characters; a longer one is refused with "Use at most 40 characters". Names
needn't differ. A game created without one is called after the player who has been in it longest, by their
current username, as in "Ana's game". The empty "Name" field shows that name as a hint.

#### Scenario: [lobby.name#given] Trimmed, and too long
- **WHEN** a game is created with the name `  Friday battle  `, and another is tried with a 41-character name
- **THEN** the first is called "Friday battle", and the second shows "Use at most 40 characters" and isn't created

#### Scenario: [lobby.name#default] Without a name
- **GIVEN** the player `Ana` at `/games/new`, where "Name" is empty and hints "Ana's game"
- **WHEN** they create the game, `Bo` joins it, `Ana` changes their username to `Anabel` and later leaves
- **THEN** the game was called "Ana's game", then "Anabel's game", and is now called "Bo's game"

### Requirement: [lobby.private] Private games have a password
Choosing "Private" SHALL show a "Password" field, which needs 4 to 64 characters, kept exactly as typed; otherwise
"Use 4 to 64 characters" shows and nothing is created. The database holds the password only as a salted hash made
to be slow to guess.

#### Scenario: [lobby.private#create] A private game
- **WHEN** a game is created with "Private" and the password `swordfish`
- **THEN** its page reads "Private", and the database's files and the server's output don't contain `swordfish`

#### Scenario: [lobby.private#length] Too short and too long
- **WHEN** a private game is tried with an empty password, with `abc` and with a 65-character one
- **THEN** each shows "Use 4 to 64 characters", and no game is created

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

### Requirement: [lobby.join] Joining a game
To a player who isn't in it, a game's page SHALL show "Join" instead, or "This game is full" when no seat is free. "Join"
adds them as its last player and shows the page as its players see it. A game never has more players than seats:
if the last seat has just gone, the page shows "This game is full".

#### Scenario: [lobby.join#public] A public game
- **GIVEN** `Ana`'s public Triumph! game
- **WHEN** `Bo` opens it from "Open games" and clicks "Join"
- **THEN** its page shows `Ana`, `Bo`, "2 of 2 players" and "Leave", and the game is in `Bo`'s "My games"

#### Scenario: [lobby.join#full] A full game
- **GIVEN** a Triumph! game with two players
- **WHEN** `Cy` opens its page
- **THEN** it reads "This game is full" and has no "Join"

#### Scenario: [lobby.join#race] Two players and one seat
- **GIVEN** `Ana`'s Triumph! game, open in the browsers of `Bo` and `Cy`
- **WHEN** both click "Join" at the same time
- **THEN** exactly one of them is in the game, and the other's page reads "This game is full"

#### Scenario: [lobby.join#twice] Already in it
- **GIVEN** `Bo` has `Ana`'s Generic game for 3 open in two tabs
- **WHEN** they click "Join" in both
- **THEN** both tabs show them in the game, and it has "2 of 3 players"

### Requirement: [lobby.join-private] Joining with the password
The page of a private game SHALL ask a player who isn't in it for "Password" beside "Join". A wrong one shows "Wrong
password" and joins nothing. The server checks it, whatever the page asked for. A player who left needs it again.

#### Scenario: [lobby.join-private#right] Wrong, then right
- **GIVEN** `Ana`'s private game with the password `swordfish`
- **WHEN** `Bo` tries `Swordfish`, and then `swordfish`
- **THEN** the first shows "Wrong password" and `Bo` isn't in the game, and the second puts them in it

#### Scenario: [lobby.join-private#server] Without a password
- **WHEN** the server is asked to add `Bo` to that game with no password and no invite
- **THEN** it refuses, and `Bo` isn't in the game

### Requirement: [lobby.guesses] Limits on guessing a password
In production the server SHALL refuse a player's attempts at a game's password after 5 wrong ones in 15 minutes, right
or wrong, with "Too many attempts. Try again later." Other players, other games and invite links aren't affected.

#### Scenario: [lobby.guesses#five] The sixth attempt
- **GIVEN** a production server and a private game for 3
- **WHEN** `Bo` tries 5 wrong passwords and then the right one within a minute, and `Cy` tries the right one
- **THEN** `Bo`'s sixth attempt shows "Too many attempts. Try again later.", and `Cy` is in the game
- **AND** 16 minutes after the first attempt, `Bo` joins with the right password

#### Scenario: [lobby.guesses#at-once] All at once
- **GIVEN** a production server and a private game
- **WHEN** `Bo` sends 20 different wrong passwords at the same time
- **THEN** 5 answers are "Wrong password" and 15 are "Too many attempts. Try again later."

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

### Requirement: [lobby.leave] Leaving a game
"Leave" SHALL ask first, in a dialog with "Leave" and "Cancel", and then free the player's seat and open `/games`. When
the last player leaves, the game is deleted; the dialog then says "You are the only player, so the game will be
deleted." No player can remove another.

#### Scenario: [lobby.leave#creator] The creator leaves
- **GIVEN** a game that `Ana` created and `Bo` joined
- **WHEN** `Ana` clicks "Leave" and confirms it
- **THEN** `/games` is shown, the game isn't in `Ana`'s "My games", and its page shows `Bo` as the only player

#### Scenario: [lobby.leave#last] The last player leaves
- **GIVEN** a game with only `Ana`
- **WHEN** they click "Leave", read the dialog and confirm it, and then open the game's address
- **THEN** the dialog said that the game will be deleted, and the page reads "Game not found"

#### Scenario: [lobby.leave#cancel] Changing one's mind
- **WHEN** `Ana` clicks "Leave" and then "Cancel"
- **THEN** the game's page is shown and `Ana` is still in the game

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

### Requirement: [lobby.refresh] Pages keep up with the others
While `/games` or a game's page is visible, it SHALL show what other players change within 6 seconds, without a reload.
In a hidden tab it asks the server nothing, and it catches up at once when shown again. When the server doesn't
answer, the page keeps what it showed, with "Can't reach the server. Trying again…" until it does.

#### Scenario: [lobby.refresh#joined] Someone joins
- **GIVEN** `Ana` has their game's page open
- **WHEN** `Bo` joins the game
- **THEN** within 6 seconds, and without a reload, the page shows `Bo` and "2 of 2 players"

#### Scenario: [lobby.refresh#hidden] A hidden tab
- **GIVEN** `/games` in a tab that has just been hidden
- **WHEN** a minute passes, and the tab is shown again
- **THEN** no request was sent during that minute, and one is sent at once when the tab is shown

#### Scenario: [lobby.refresh#unreachable] The server doesn't answer
- **GIVEN** `/games` showing one open game
- **WHEN** every request fails for a while, and then they succeed again
- **THEN** the row stays, the message shows after the first failure, and it goes after the first success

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

### Requirement: [lobby.delete-account] Deleting an account leaves its games
Deleting an account (`account.delete`) SHALL first take the player out of every game, exactly as leaving each one
does: seats come free, and games with nobody left are deleted.

#### Scenario: [lobby.delete-account#leaves] Alone in one, together in another
- **GIVEN** `Ana` is alone in "Duel", and created "Skirmish", which `Bo` joined
- **WHEN** `Ana` deletes their account
- **THEN** "Duel" no longer exists, "Skirmish" has `Bo` as its only player, and no row about games holds `Ana`'s ID

### Requirement: [lobby.persist] Games survive a restart
Games, their players and their invite links SHALL be kept when the server restarts.

#### Scenario: [lobby.persist#restart] After a restart
- **GIVEN** a private game with `Ana` and a free seat, and its copied invite link
- **WHEN** the server is stopped and started again with the same database
- **THEN** the game is in `Ana`'s "My games", and `Bo` can join through the link
