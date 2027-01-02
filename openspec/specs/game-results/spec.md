# game-results Specification

## Purpose

How an online game ends and what is kept of it: recording a result, conceding, games that are abandoned, reopening a
game, and the list of past games. A game is "finished" while it has a result; its players are the accounts in it.

## Requirements

### Requirement: [result.finish] Finishing a game
"Finish game…" SHALL open a dialog titled "Finish game" that asks for the result, with "Finish" and "Cancel". It is on
the page of an unfinished game with two or more players, to its players, and in the table's menu (`result.menu`).
"Finish" is disabled until a result is chosen. It finishes the game at once, without asking the others.

#### Scenario: [result.finish#page] From the game's page
- **GIVEN** the Triumph! game of `Ana` and `Bo`
- **WHEN** `Ana` clicks "Finish game…" on its page, chooses "Bo won" and clicks "Finish"
- **THEN** "Finish" was disabled until the choice, and the page reads "Bo won"
- **AND** within 6 seconds `Bo`'s open page of the game reads the same, without a reload

#### Scenario: [result.finish#cancel] Changing one's mind
- **WHEN** `Ana` chooses "Bo won" in the dialog and clicks "Cancel"
- **THEN** the game isn't finished, and the dialog has nothing chosen when it is opened again

#### Scenario: [result.finish#alone] One player
- **GIVEN** a game with only `Ana`
- **WHEN** they open its page
- **THEN** it has neither "Finish game…" nor "Concede…"

### Requirement: [result.choices] The results to choose from
With two players in the game, the dialog SHALL offer "<username> won" for each in the order they joined, then "Draw" and
"No result". With more, it offers "Win", "Draw" and "No result", and "Win" shows a checkbox for each player, of which at
least one and not all must be ticked. Nothing is chosen at first.

#### Scenario: [result.choices#two] Two players
- **GIVEN** a Generic game for 4 with `Ana` and `Bo`
- **WHEN** `Bo` opens the dialog
- **THEN** it offers "Ana won", "Bo won", "Draw" and "No result", with none chosen

#### Scenario: [result.choices#several] Two winners of four
- **GIVEN** a Generic game with `Ana`, `Bo`, `Cy` and `Di`
- **WHEN** `Ana` chooses "Win", ticks all four, unticks `Bo` and `Di`, and clicks "Finish"
- **THEN** "Finish" was disabled with none and with all four ticked, and the result is "Ana and Cy won"

### Requirement: [result.text] How a result reads
A result SHALL read "<username> won", "<username> and <username> won" or "<username>, <username> and <username> won",
with the winners in the order they joined; "<username> won, <username> conceded"; "Draw"; "No result"; or "Abandoned".
Usernames are the current ones.

#### Scenario: [result.text#forms] Each form
- **GIVEN** players who joined in the order `Ana`, `Bo`, `Cy`, `Di`
- **WHEN** the results are: `Bo` won; `Cy` and `Ana` won; `Di`, `Bo` and `Ana` won; `Ana` conceded to `Bo`; a draw; no
  result; abandoned
- **THEN** they read "Bo won", "Ana and Cy won", "Ana, Bo and Di won", "Bo won, Ana conceded", "Draw", "No result" and
  "Abandoned"

#### Scenario: [result.text#renamed] A new username
- **GIVEN** a game that `Bo` won
- **WHEN** `Bo` changes their username to `Bob`, and `Ana` opens the game's page
- **THEN** it reads "Bob won"

### Requirement: [result.concede] Conceding
While exactly two players are in an unfinished game, "Concede…" SHALL be beside "Finish game…". It asks "Concede this
game? <username> wins.", naming the other player, with "Concede" and "Cancel". "Concede" finishes the game with the
other player as the winner and the one who clicked as the one who conceded.

#### Scenario: [result.concede#two] Giving up
- **GIVEN** the game of `Ana` and `Bo`
- **WHEN** `Ana` clicks "Concede…" and confirms it
- **THEN** the dialog read "Concede this game? Bo wins.", and the game's page reads "Bo won, Ana conceded"

#### Scenario: [result.concede#cancel] Changing one's mind
- **WHEN** `Ana` clicks "Concede…" and then "Cancel"
- **THEN** the game isn't finished

#### Scenario: [result.concede#three] Three players
- **GIVEN** a Generic game with `Ana`, `Bo` and `Cy`
- **WHEN** `Ana` opens its page
- **THEN** it has "Finish game…" and no "Concede…"

### Requirement: [result.leave-hint] Leaving isn't conceding
While two or more players are in an unfinished game, the "Leave" dialog (`lobby.leave`) SHALL also say "Leaving records
no result.", and with exactly two, "Leaving records no result. To give up, use Concede."

#### Scenario: [result.leave-hint#two] Two players
- **GIVEN** the game of `Ana` and `Bo`, and `Ana`'s other game, which nobody joined
- **WHEN** `Ana` clicks "Leave" on the page of each
- **THEN** the first dialog says "Leaving records no result. To give up, use Concede.", and the second doesn't

### Requirement: [result.server] What the server accepts
The server SHALL finish and reopen a game only for its signed-in players. It refuses a result whose winners are none,
all of the players or someone else, and conceding with more or fewer than two players. If the players are no longer
the ones the dialog showed, it refuses with "The players have changed. Open this again."; if the game is already
finished, with "This game is already finished."

#### Scenario: [result.server#refused] Requests it refuses
- **GIVEN** an unfinished Generic game with `Ana`, `Bo` and `Cy`, and a finished one of `Ana` and `Bo`
- **WHEN** the server is asked to finish the first without a session, by `Di`, by `Ana` with no winner, with all three,
  with `Di`, and by conceding; and to reopen the second without a session and by `Cy`
- **THEN** it refuses all eight, and neither game has changed

#### Scenario: [result.server#players-changed] Someone left meanwhile
- **GIVEN** `Ana` has the "Finish game" dialog open in a Generic game with `Ana`, `Bo` and `Cy`
- **WHEN** `Cy` leaves, and `Ana` chooses `Bo` as the winner and clicks "Finish"
- **THEN** the dialog shows "The players have changed. Open this again." and the game isn't finished

#### Scenario: [result.server#same-time] Two at once
- **GIVEN** `Ana` and `Bo` both have the dialog open
- **WHEN** `Ana` finishes with "Draw", and `Bo` then clicks "Finish" with "Bo won"
- **THEN** the result is "Draw", and `Bo` sees "This game is already finished."

### Requirement: [result.page] A finished game's page
To its players, a finished game's page SHALL show its name, its pack's name, the result, who finished it and when, as in
"Finished by Ana on 2 January 2027" in the browser's time zone, and the players it had when it finished, in the order
they joined. It has "Open table", "Reopen game" and "Remove from my games", and none of the other buttons. An abandoned
game reads "Finished on" and the date.

#### Scenario: [result.page#player] For a player in it
- **GIVEN** `Ana` finished the Triumph! game "Friday battle" of `Ana` and `Bo` on 2 January 2027 with "Bo won"
- **WHEN** `Bo` opens its page
- **THEN** it reads "Friday battle", "Triumph!", "Bo won", "Finished by Ana on 2 January 2027", `Ana` and `Bo`
- **AND** its buttons are "Open table", "Reopen game" and "Remove from my games"

#### Scenario: [result.page#free-seat] With a seat never taken
- **GIVEN** a finished Generic game for 4 that had two players
- **WHEN** one of them opens its page
- **THEN** it has no "Copy invite link" and doesn't read how many seats are taken

### Requirement: [result.private] Only its players see a finished game
To anyone who isn't in it, a finished game's page SHALL read only "This game is finished", with a link to `/games`,
also through its invite link. The server sends them nothing else about it and lets nobody join it. This comes before
`lobby.join` and `lobby.join-private`.

#### Scenario: [result.private#visitor] A stranger
- **GIVEN** the finished public Generic game "Skirmish" for 3 of `Ana` and `Bo`
- **WHEN** `Cy` opens `/games`, then the game's page, and then its invite link
- **THEN** "Skirmish" isn't under "Open games", and both pages read "This game is finished", without "Join"
- **AND** nothing the server sent holds "Skirmish", `Ana`, `Bo` or the result

#### Scenario: [result.private#join] Joining too late
- **GIVEN** `Cy` has the page of that game open from before it was finished
- **WHEN** they click "Join" right after `Ana` finishes it
- **THEN** `Cy` isn't in the game, and the page reads "This game is finished"

### Requirement: [result.table] A finished game's table
The table of a finished game SHALL open for its players as it was left, and read "This game is finished (<result>). You
can look around, but not change the table." Nothing can change it, as in `online.disconnected`: the camera, selecting,
measuring and "Save game" still work. The server refuses every new change to it.

#### Scenario: [result.table#view-only] Looking at it
- **GIVEN** a game with one move of a stand to (100, 0), finished with "Bo won"
- **WHEN** `Ana` opens its table, drags the stand, presses Delete with it selected, pans and measures
- **THEN** it reads "This game is finished (Bo won). You can look around, but not change the table.", the stand is at
  (100, 0), "Undo" and "Redo" are disabled, the camera moves and the ruler measures

#### Scenario: [result.table#server] Changes sent anyway
- **GIVEN** a finished game with 3 steps
- **WHEN** the server is sent a valid move, an undo of step 3, and step 2 again with its ID, by `Ana`
- **THEN** it refuses the first two, answers the third as it did the first time, and the game has 3 steps

### Requirement: [result.live] Finishing while the table is open
When a game is finished or reopened, every open table of it SHALL follow within 1 second, without a reload, and one
that reconnects follows when it does. The other players see "<username> finished the game: <result>" or "<username>
reopened the game". A drag or turn in progress ends with nothing applied. Changes not yet numbered are refused
(`online.own`).

#### Scenario: [result.live#finish] Finished and reopened
- **GIVEN** `Ana` and `Bo` at the same table, and `Bo` is dragging a unit
- **WHEN** `Ana` finishes the game with "Draw", `Bo` releases the button, and `Ana` then reopens it on the game's page
- **THEN** `Bo` saw "Ana finished the game: Draw", the unit stayed where it was, and the table read that the game is
  finished
- **AND** `Bo` then saw "Ana reopened the game", and can drag the unit

#### Scenario: [result.live#order] A move at the same time
- **GIVEN** a game with 3 steps
- **WHEN** the server receives a move of `Bo`'s and `Ana`'s result at the same moment
- **THEN** either the move is step 4, or it is refused and taken back on `Bo`'s table, and no step is ever added after
  the game was finished

#### Scenario: [result.live#away] Finished while disconnected
- **GIVEN** `Bo`'s table has lost its connection, with a move that the server never received
- **WHEN** `Ana` finishes the game, and `Bo`'s connection comes back
- **THEN** `Bo`'s table reads that the game is finished, and the move is taken back

### Requirement: [result.menu] Finishing from the table
While a game is unfinished and has two or more players, its table's "Game" menu SHALL have "Finish game…" between
"Theme" and "Game page", and, with exactly two, "Concede…" after it. They open the same dialogs as on the game's page,
and the table stays open afterwards.

#### Scenario: [result.menu#items] Its items
- **GIVEN** `Ana` at the table of a Generic game with `Ana` and `Bo`
- **WHEN** they open the "Game" menu, choose "Finish game…", "Bo won" and "Finish", and open the menu again
- **THEN** it first read "Save game", "Players…", "Table", "Units", "Theme", "Finish game…", "Concede…", "Game page" and
  "Home", and then the same without "Finish game…" and "Concede…"
- **AND** the table is still shown, and reads that the game is finished

#### Scenario: [result.menu#joins] Someone joins
- **GIVEN** `Ana` alone at the table of a Generic game for 3
- **WHEN** `Bo` joins, and then `Cy`
- **THEN** the menu had neither item, then both, and then only "Finish game…"

### Requirement: [result.reopen] Reopening a game
"Reopen game" SHALL ask first, in a dialog with "Reopen" and "Cancel", and then clear the result: the game is unfinished
again, with the players still in it, the same table and the same undo and redo steps. Seats of players who removed it or
deleted their account are free. If any of its players is in 20 unfinished games, it shows "A player in this game is
already in 20 games, so it can't be reopened." and changes nothing.

#### Scenario: [result.reopen#wrong] A wrong winner
- **GIVEN** a game with two moves, one undone, that `Ana` finished by mistake with "Ana won"
- **WHEN** `Bo` clicks "Reopen game", confirms it, and finishes it with "Bo won"
- **THEN** in between, the game was in both players' "My games" and its table had one step to undo and one to redo
- **AND** the result is now "Bo won", finished by `Bo`

#### Scenario: [result.reopen#removed] A player who removed it
- **GIVEN** a finished Triumph! game of `Ana` and `Bo`, which `Bo` has removed from their games
- **WHEN** `Ana` reopens it
- **THEN** its page reads "1 of 2 players", and it is under `Cy`'s "Open games"

#### Scenario: [result.reopen#limit] Too many games
- **GIVEN** a finished game of `Ana` and `Bo`, and `Bo` is in 20 unfinished games
- **WHEN** `Ana` reopens it
- **THEN** the message shows, and the game is still finished

### Requirement: [result.abandoned] Abandoned games
At the start of every hour (UTC) the server SHALL finish as "Abandoned" each unfinished game with two or more players
that has had no step (`online.log`) for 90 days or more, counted from its last step or, if later, from when it was
created, last joined or last reopened. A failure is logged, and the next run tries again.

#### Scenario: [result.abandoned#steps] Ninety days without a step
- **GIVEN** a game of `Ana` and `Bo` whose last step was on 10 January at 10:30 UTC
- **WHEN** the clean-ups run every hour
- **THEN** on 10 April at 10:15 UTC it is unfinished, and at 11:15 it is in both players' past games as "Abandoned"

#### Scenario: [result.abandoned#reopened] Reopened
- **GIVEN** that game, reopened by `Ana` on 1 May at 10:30 UTC and not changed since
- **WHEN** the clean-ups run every hour
- **THEN** it is unfinished on 30 July at 10:15 UTC, and "Abandoned" at 11:15

#### Scenario: [result.abandoned#never-played] Joined and never played
- **GIVEN** a game created on 1 January that `Bo` joined on 5 January at 10:30 UTC, with no steps
- **WHEN** the clean-ups run every hour
- **THEN** it is unfinished on 5 April at 10:15 UTC, and "Abandoned" at 11:15

#### Scenario: [result.abandoned#failure] One that fails
- **GIVEN** a game that is due, and a database that refuses writes at 11:00 and works again before 12:00
- **WHEN** 11:00 and 12:00 pass
- **THEN** the server logged the failure and kept answering, and the game is "Abandoned" after 12:00

### Requirement: [result.remove] Removing a past game
"Remove from my games" SHALL ask first, in a dialog with "Remove" and "Cancel", and then open `/games/past`. The game is
no longer the player's: they see it as `result.private` says. The others keep it, with the player still named in it.
When nobody is left in it, it is deleted with its table and log; the dialog then says "Nobody else has kept this game,
so it will be deleted." Nothing else deletes a finished game.

#### Scenario: [result.remove#one] One of two
- **GIVEN** the finished game of `Ana` and `Bo` that `Bo` won
- **WHEN** `Bo` removes it
- **THEN** it isn't in `Bo`'s past games and its page reads "This game is finished" to them
- **AND** to `Ana` it still reads "Bo won" and lists `Ana` and `Bo`

#### Scenario: [result.remove#last] The last one
- **GIVEN** that game, after `Bo` removed it
- **WHEN** `Ana` clicks "Remove from my games", reads the dialog, confirms it, and opens the game's address
- **THEN** the dialog said that the game will be deleted, the page reads "Game not found", and the database has no row
  of the game, its table, its log or its result

#### Scenario: [result.remove#kept] Kept without a limit
- **GIVEN** a finished game that only `Ana` has kept, finished 2 years ago
- **WHEN** a clean-up runs
- **THEN** the game is still in `Ana`'s past games

### Requirement: [result.deleted-player] A player who deleted their account
Deleting an account SHALL remove it from its finished games as `result.remove` does. Wherever a finished game names that
player, it reads "Deleted player" instead.

#### Scenario: [result.deleted-player#shown] What the other sees
- **GIVEN** the finished game of `Ana` and `Bo` that `Ana` finished with "Ana won"
- **WHEN** `Ana` deletes their account, and `Bo` opens the game's page and their past games
- **THEN** the page reads "Deleted player won" and "Finished by Deleted player on" with the date, and lists "Deleted
  player" and `Bo`; the row in the past games names "Deleted player" too
- **AND** no row about games holds `Ana`'s ID or username

### Requirement: [past.list] The list of past games
`/games/past`, linked as "Past games" from `/games`, SHALL list the finished games that the player is in, the one
finished last first. Each row shows the game's name, its pack's name, the result, the date it finished and the players
it had, and links to its page. It shows 50, and "Show more" adds the next 50 while there are more. With none, it reads
"No past games yet."

#### Scenario: [past.list#rows] What is listed
- **GIVEN** `Ana` and `Bo` finished "Duel", a Triumph! game, on 1 January 2027 with "Bo won", and then "Skirmish", a
  Generic game, on 2 January 2027 with "Draw"; and they are in the unfinished game "Siege"
- **WHEN** `Ana` clicks "Past games" on `/games`
- **THEN** `/games/past` holds two rows: "Skirmish" with "Generic", "Draw", "2 January 2027", `Ana`, `Bo`, and then
  "Duel" with "Triumph!", "Bo won", "1 January 2027", `Ana`, `Bo`

#### Scenario: [past.list#more] More than fifty
- **GIVEN** `Ana` has 120 past games
- **WHEN** they open `/games/past` and click "Show more" twice
- **THEN** it showed 50 rows, then 100, and then all 120 without "Show more", each game once

#### Scenario: [past.list#empty] None yet
- **WHEN** a player with no finished games opens `/games/past`
- **THEN** it reads "No past games yet."

#### Scenario: [past.list#access] Signed out
- **GIVEN** a signed-out browser
- **WHEN** `/games/past` is opened and `Ana` signs in
- **THEN** `/sign-in` was shown, and then `Ana`'s past games
