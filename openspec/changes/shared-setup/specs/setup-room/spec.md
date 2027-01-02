# Spec Delta

## Purpose

The room of an online game: the part of its page where the players choose their armies, unseen by each other, before its
table opens. A game is "in its room" from when it is created until all its players are ready.

## ADDED Requirements

### Requirement: [room.games] Which games have a room
An online Triumph! game SHALL start in its room, and its page then shows the room to its players. A Generic game never has
one, and neither does a game created before this change.

#### Scenario: [room.games#new] New games
- **WHEN** `Ana` creates a Triumph! game and a Generic game and opens the page of each
- **THEN** the first has the section "Your army" and no "Open table", and the second has "Open table" and no "Your army"

#### Scenario: [room.games#older] A game from before
- **GIVEN** a database from before this change with a Triumph! game of `Ana` and `Bo` with 3 steps
- **WHEN** the server is updated and `Ana` opens the game's page and its table
- **THEN** the page has "Open table" and no "Your army", and the table shows the state after step 3

### Requirement: [room.army] Choosing an army
"Your army" SHALL have the Faction, Invasion rating, Maneuver rating and Home topography of `tgen.armies` and
`tgen.faction`, for the player alone, "Import list…" and "Ready". "Import list…" works as in `army.players-dialog`: it sets
the Faction and shows "List: <list name>" until another Faction is chosen. A list isn't needed. "Ready" is disabled until
every field is answered.

#### Scenario: [room.army#import] From a list to ready
- **GIVEN** `Ana` in the room of a new Triumph! game
- **WHEN** they import the sample list of `triumph-armies`
- **THEN** "Ready" was disabled before, the fields show "Gilgamesh Era Sumerian (2799–2334 BC)", "2", "2" and "Delta", it reads
  "List: Kish at dawn", and "Ready" is enabled

#### Scenario: [room.army#no-list] Without a faction or a list
- **GIVEN** `Ana` in the room of a new Triumph! game
- **WHEN** they set Invasion rating to 3 and choose "Steppe"
- **THEN** "Ready" is enabled

#### Scenario: [room.army#several] A rating to choose
- **WHEN** `Ana` sets their Faction to "Alexandrian Macedonian (335–319 BC)"
- **THEN** Invasion rating reads "Choose…", and "Ready" is disabled until one of its two entries is chosen

### Requirement: [room.ready] Ready
"Ready" SHALL store the army and mark the player as ready, also while a seat is free. Their fields then can't be changed, and
"Not ready" replaces "Ready": it takes the mark back and keeps the army. An army that was never marked ready is forgotten
when the page is left.

#### Scenario: [room.ready#alone] Before anyone joins
- **GIVEN** `Ana` alone in a new Triumph! game, with the sample list imported
- **WHEN** they click "Ready", the server is restarted, and they reload the page
- **THEN** it reads "List: Kish at dawn" with "Not ready", and the fields are disabled

#### Scenario: [room.ready#back] Changing one's mind
- **GIVEN** that game
- **WHEN** `Ana` clicks "Not ready"
- **THEN** the fields still show the sample list's army and can be changed, and "Ready" is enabled

### Requirement: [room.hidden] Armies are hidden until both are ready
In the room a player SHALL see of another only "<username>: choosing" or "<username>: ready", and for a free seat "Waiting
for another player to join". The server sends nobody else's army before both are ready, and never sends one to someone who
isn't in the game. The page follows the others as `lobby.refresh` says.

#### Scenario: [room.hidden#status] What the other sees
- **GIVEN** `Ana` in the room of their game, which read "Waiting for another player to join"
- **WHEN** `Bo` joins, imports the sample list and clicks "Ready"
- **THEN** within 6 seconds of each, `Ana`'s page reads "Bo: choosing" and then "Bo: ready"
- **AND** nothing the server sent `Ana` holds "Kish at dawn", `1b` or a rating of `Bo`'s

#### Scenario: [room.hidden#visitor] Someone who isn't in the game
- **GIVEN** a Triumph! game of `Ana` and `Bo`, both ready, with the sample list as `Ana`'s army
- **WHEN** `Cy` opens its page
- **THEN** nothing the server sent holds "Kish at dawn" or `1b`

### Requirement: [room.reveal] Both are ready
When both players are ready, the game SHALL leave its room: the page of each shows both armies and "Open table", and nobody is
taken to the table. An army reads "<username> (far edge)" or "<username> (near edge)", its faction or "No faction",
"Invasion <n>, Maneuver <n>, Home <topographies>", and "<list name>: <n> stands, <points>" or "No list". A player who took over
a battle (`room.take-over`) chose no army in the room, so the page shows none for them.

#### Scenario: [room.reveal#both] The armies
- **GIVEN** `Ana`, who created the game, is ready with the sample list, and `Bo` has chosen no faction, 3, 1 and "Steppe"
- **WHEN** `Bo` clicks "Ready"
- **THEN** `Bo`'s page reads "Ana (far edge)", "Gilgamesh Era Sumerian (2799–2334 BC)", "Invasion 2, Maneuver 2, Home Delta"
  and "Kish at dawn: 12 stands, 42.5 points"; and "Bo (near edge)", "No faction", "Invasion 3, Maneuver 1, Home Steppe" and
  "No list"; with "Open table"
- **AND** within 6 seconds `Ana`'s page shows the same, still at `/games/<id>`

#### Scenario: [room.reveal#same-time] Both at once
- **GIVEN** `Ana` and `Bo` with all fields answered
- **WHEN** both click "Ready" at the same moment
- **THEN** the game leaves its room once, and both open the same table

### Requirement: [room.start] The table that two armies make
The table SHALL start as a new Triumph! game whose players are, in the order they joined, seat 1 in red and seat 2 in blue,
each with their username as the name and their faction; with each imported list in reserve (`army.import`); and with a setup
(`prep.state`) at `topography` that holds both armies' ratings and homes. Nothing of this can be undone.

#### Scenario: [room.start#state] What is on the table
- **GIVEN** the game of `room.reveal#both`
- **WHEN** `Bo` opens the table
- **THEN** the players are "Ana", red, with the faction `1b`, and "Bo", blue, without one; "Ana" has 12 stands in reserve
  under "Kish at dawn"; and the "Battle setup" panel is at "Topography" with both armies answered and "Roll" enabled
- **AND** "Undo" is disabled, and the table and the 3D view are those of a new Triumph! game

### Requirement: [room.table] No table while in the room
While a game is in its room its table SHALL be closed to everyone: its address shows `/games/<id>`, its page has no "Open
table", and the server sends and accepts nothing about the table. Finishing, conceding and leaving work as for any game.

#### Scenario: [room.table#address] Opened too early
- **GIVEN** `Ana` ready in the room of their game, and `Bo` choosing
- **WHEN** `Ana` opens `/games/<id>/table`
- **THEN** `/games/<id>` is shown with the room

#### Scenario: [room.table#server] Asked anyway
- **WHEN** the server is asked by `Ana` for that game's table, and is sent a change to it
- **THEN** it refuses both, and the game has no steps

### Requirement: [room.unready] Changing an army after the reveal
While the table has a setup (`prep.state`) without a roll, and not after "Start again" (`prep.restart`), the page of a game
that has left its room SHALL have "Not ready". It asks "Change your army? The
table closes until you are both ready again, and then starts anew.", with "Not ready" and "Cancel". Confirmed, it puts the
game back in its room, with the other player still ready, and open tables go to `/games/<id>`.

#### Scenario: [room.unready#before] Before the first roll
- **GIVEN** `Ana` and `Bo` at the table of their new game, where `Bo` has added a token
- **WHEN** `Ana` confirms "Not ready" on the game's page, chooses another faction and clicks "Ready"
- **THEN** `Bo`'s table went to `/games/<id>` within 1 second of the confirmation, and showed "Ana: choosing" and "Not ready"
- **AND** the table then opens as `room.start` says, with the new faction, without the token, and with "Undo" disabled

#### Scenario: [room.unready#after] After the first roll
- **GIVEN** `Ana` has the dialog open
- **WHEN** `Bo` rolls for topography, and `Ana` confirms the dialog
- **THEN** it shows "The battle has begun, so armies can't be changed here.", and the game and its table stay as they were
- **AND** within 6 seconds "Not ready" is gone from `Ana`'s page

#### Scenario: [room.unready#again] After starting the setup again
- **GIVEN** `Ana` and `Bo` in their deployment, with units on the table
- **WHEN** `Bo` chooses "Set up battle…" and "Start again", and `Ana` opens the game's page
- **THEN** it has no "Not ready"

#### Scenario: [room.unready#ended] After ending the setup without a roll
- **GIVEN** `Ana` and `Bo` at the table of their new game, before any roll
- **WHEN** `Bo` clicks "End setup", and `Ana` opens the game's page
- **THEN** it has no "Not ready"

#### Scenario: [room.unready#stale] A table that was away
- **GIVEN** `Bo`'s table lost its connection before any step
- **WHEN** `Ana` goes back to the room, changes the faction and is ready again, and `Bo`'s connection comes back
- **THEN** `Bo`'s table shows the new start, with `Ana`'s new faction

### Requirement: [room.leave] Someone leaves during the setup
When a player leaves a game that had a room, deletes their account, or is missing when the game is reopened, and the table has a
setup (`prep.state`), the game SHALL go back to its room as in `room.unready`. Whoever stays keeps their army and whether
they are ready, and the other's is forgotten.

#### Scenario: [room.leave#setup] Another opponent
- **GIVEN** `Ana` and `Bo`, whose setup is at "Pieces"
- **WHEN** `Bo` leaves the game, and `Cy` joins, chooses an army and clicks "Ready"
- **THEN** after `Bo` left, `Ana`'s table went to the game's page, reading "Waiting for another player to join" and "Not ready"
- **AND** the table then starts as `room.start` says with "Ana" and "Cy", at "Topography", with `Ana`'s army as before

#### Scenario: [room.leave#room] Leaving the room
- **GIVEN** `Ana`, who created the game and is ready, and `Bo`, who is choosing
- **WHEN** `Ana` leaves and `Cy` joins, and both who are there get ready
- **THEN** "Bo" is the far player and "Cy" the near one

#### Scenario: [room.leave#reopened] Reopened without them
- **GIVEN** a game finished during its setup, which `Bo` then removed from their games
- **WHEN** `Ana` reopens it
- **THEN** it is in its room, with `Ana` ready

### Requirement: [room.take-over] Joining a battle under way
When a player leaves a game that had a room and its table has no setup, the table SHALL stay as it is. Whoever joins then takes
the free player: their username replaces that player's name, in one `players.set` of theirs, unless another player has that
name. The colour, the faction and everything on the table stay.

#### Scenario: [room.take-over#battle] A new opponent in a battle
- **GIVEN** `Ana` and `Bo`, whose deployment is at `army`, with units of both on the table
- **WHEN** `Bo` leaves and `Cy` joins
- **THEN** the table never closed for `Ana`, its players are "Ana" and "Cy", and the units that were "Bo"'s are "Cy"'s
- **AND** the page of each shows "Open table", no "Your army", and `Ana`'s army as the only one

### Requirement: [room.server] What the room's server accepts
The server SHALL take an army and "Ready" or "Not ready" only from a signed-in player of the game, and only for themselves. It
refuses an army with a faction that doesn't exist, ratings or a home that aren't an entry of the faction's, a field
unanswered, or a list of more than 300 stands. It changes nothing when it refuses.

#### Scenario: [room.server#refused] Requests it refuses
- **GIVEN** `Ana` and `Bo` in the room of a game, and `Cy`, who isn't in it
- **WHEN** the server is sent an army without a session and by `Cy`; and by `Ana` one with the faction `999z`, one with the
  faction `1b` and the invasion rating 4, one without a home, and one with a list of 301 stands
- **THEN** it refuses all six, and both players are still choosing

#### Scenario: [room.server#finished] A finished game
- **GIVEN** a game that was finished in its room
- **WHEN** the server is sent an army by `Ana`
- **THEN** it refuses it
