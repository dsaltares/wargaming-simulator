# shared-table Specification

## Purpose

The table of an online game: everyone in the game sees and changes the same table, in one shared history that the
server orders, checks and stores. A "step" here is a command, an undo or a redo that the server has accepted.

## Requirements

### Requirement: [online.open] The table of an online game
`/games/<id>/table` SHALL show the toolbar and the 3D view with the game's table, to the game's players, whether or not
anyone else has joined or is there. Anyone else with an account and a username is sent to `/games/<id>`; without such a
game it reads "Game not found", with a link to `/games`. Until the table arrives it reads "Opening the table…".

#### Scenario: [online.open#alone] Alone in a new game
- **GIVEN** the Triumph! game that `Ana` has just created
- **WHEN** they click "Open table" on its page
- **THEN** `/games/<id>/table` shows the toolbar and a 960 × 640 mm table with its deployment zones

#### Scenario: [online.open#visitor] Not in the game
- **GIVEN** `Cy` isn't in `Ana`'s game
- **WHEN** `Cy` opens the address of its table, and then `/games/nope/table`
- **THEN** the game's page is shown, with "Join", and then "Game not found"

#### Scenario: [online.open#signed-out] Signed out
- **GIVEN** a signed-out browser
- **WHEN** the address of the table is opened and `Ana` signs in
- **THEN** `/sign-in` was shown, and then the table

#### Scenario: [online.open#unreachable] The server doesn't answer
- **GIVEN** `Ana` opens the table while the server doesn't answer
- **WHEN** 15 seconds pass, and the server answers again
- **THEN** the page read "Opening the table…", and within 10 seconds of the server's return shows the table, without a
  reload

### Requirement: [online.start] How the table starts
An online game's table SHALL start as the new game of its pack (`state.initial`, `pack.new-game`), with the default
players (`player.default`) whoever is in the game and however many seats it has. It is made once: everyone gets the
same IDs.

#### Scenario: [online.start#same] The same for both
- **GIVEN** a Generic game with `Ana` and `Bo`, whose table nobody has opened
- **WHEN** both open it at the same time
- **THEN** both show one stand at (0, 0), and the two game states encode to the same text

#### Scenario: [online.start#older] A game from before tables
- **GIVEN** a database from before this change with a Triumph! game of `Ana`
- **WHEN** the server is updated and `Ana` opens the game's table
- **THEN** it is a new Triumph! game

### Requirement: [online.access] Who can reach a table
The server SHALL send a game's table to, and accept changes from, only its signed-in players. It refuses connections
from pages of other sites. When a player leaves the game or deletes their account, their connections to it close at
once, and a table still open goes to `/games/<id>`, or to `/sign-in` without an account. Every change is checked again.

#### Scenario: [online.access#refused] Connections that are refused
- **WHEN** the server is asked for the table of `Ana`'s game without a session, by `Cy`, who isn't in it, and with
  `Ana`'s cookie and the header `Origin: https://evil.test`
- **THEN** it refuses all three and sends nothing about the table

#### Scenario: [online.access#left] Leaving in another tab
- **GIVEN** `Bo` has the table of `Ana`'s game open in one tab and the game's page in another
- **WHEN** they leave the game in the second, and `Ana` then moves a stand
- **THEN** the first tab shows `/games/<id>` with "Join", and received nothing about the move

#### Scenario: [online.access#session] The session ends
- **GIVEN** `Bo` has the table open, and their session is ended by a password reset elsewhere
- **WHEN** they move a stand
- **THEN** the server refuses it, no one else sees it, and `/sign-in` is shown

### Requirement: [online.share] Everyone sees every step
Each step that the server accepts SHALL show on every open table of the game, in the same order, without a reload and
within 1 second on a working connection. Selections, measurements, cameras, and the choices kept in the browser stay
each player's own.

#### Scenario: [online.share#move] A move
- **GIVEN** `Ana` and `Bo` at the same table, with a stand at (0, 0)
- **WHEN** `Ana` drags it to (300, 0)
- **THEN** within 1 second `Bo`'s table has it where `Ana`'s has it

#### Scenario: [online.share#own-view] Views stay apart
- **GIVEN** `Ana` and `Bo` at the same table
- **WHEN** `Ana` selects a unit, pans the camera and measures
- **THEN** on `Bo`'s table nothing is selected or measured, and the camera hasn't moved

#### Scenario: [online.share#two-tabs] Two tabs of one player
- **GIVEN** `Ana` has the table open in two tabs
- **WHEN** they move a stand in the first
- **THEN** the second shows the move

### Requirement: [online.order] The server decides the order
The server SHALL apply the changes it receives one at a time, each to the state the one before left, and number the
steps of a game 1, 2, 3 and so on, without gaps. A player's own changes keep the order they were made in. A change that
fails (`state.command-errors`) or isn't a valid command is refused: it gets no number and nobody else hears of it.

#### Scenario: [online.order#both] At the same time
- **GIVEN** `Ana` and `Bo` at the same table with stands `A` and `B`
- **WHEN** `Ana` moves `A` and `Bo` moves `B` at the same moment
- **THEN** they become steps 1 and 2, in either order, and both tables end with the same text for the state

#### Scenario: [online.order#own] Several in a row
- **WHEN** `Ana` applies 20 `stand.rotate` commands without waiting for answers, the k-th to facing k
- **THEN** they are steps 1 to 20 in that order, and the stand faces 20 on every table

#### Scenario: [online.order#invalid] Refused by the server
- **WHEN** the server is sent, for a new game, a `stand.move` of an unknown stand, and then
  `{"type":"stand.fly","args":{}}`
- **THEN** it refuses both, the game has no steps, and other players receive nothing

### Requirement: [online.own] One's own changes show at once
A change other than a roll (`online.roll-wait`) SHALL show on its player's table at once, before the server answers. When
another player's step is numbered first, the table shows that step and then the player's unanswered changes on top. A
change that the server refuses is taken back, with the message "Someone else changed the table first. Your last change was
taken back."

#### Scenario: [online.own#at-once] Before the answer
- **GIVEN** a server that takes 2 seconds to answer
- **WHEN** `Ana` moves a stand to (300, 0)
- **THEN** it is at (300, 0) on `Ana`'s table by the next rendered frame, and "Undo" is enabled

#### Scenario: [online.own#both-stay] Both fit
- **GIVEN** stands `A` and `B`, and `Ana`'s move of `A` not yet answered
- **WHEN** `Bo`'s move of `B` arrives as step 1, and then `Ana`'s as step 2
- **THEN** `Ana`'s table shows both moves from step 1 on, and no message

#### Scenario: [online.own#taken-back] Only one fits
- **GIVEN** `Ana` and `Bo` at a table with unit `U`
- **WHEN** `Bo` deletes `U`, and `Ana` moves it before hearing of that
- **THEN** `U` is gone from both tables, `Ana` sees the message once, and `Bo` sees none

### Requirement: [online.once] A change is never applied twice
Every change SHALL carry an ID that its browser chose at random. When the server receives an ID that the game already
has, it applies nothing and answers as it did the first time.

#### Scenario: [online.once#resent] The answer got lost
- **GIVEN** `Ana`'s `units.move` by (100, 0) became step 1, and the connection dropped before the answer arrived
- **WHEN** the table reconnects and sends it again
- **THEN** the game still has one step, the unit moved by 100 mm once, and no message shows

#### Scenario: [online.once#restart] Across a restart
- **WHEN** the server is restarted between the first time it receives a change and the second
- **THEN** the change is still applied once

### Requirement: [online.undo] One undo and redo for everyone
Undo and redo SHALL act on the game's one history (`history.undo`, `history.redo`, `history.branch`), whoever applied
the step. Each names the command it undoes or redoes: if that is no longer the one to undo or redo, it does nothing.
The other players see "<username> undid a change" or "<username> redid a change".

#### Scenario: [online.undo#others] Undoing someone else's move
- **GIVEN** `Bo` moved a stand from (0, 0) to (100, 0)
- **WHEN** `Ana` clicks "Undo", and `Bo` then clicks "Redo"
- **THEN** the stand is at (0, 0) on both tables, and then at (100, 0) on both
- **AND** `Bo` saw "Ana undid a change", and `Ana` saw "Bo redid a change"

#### Scenario: [online.undo#same-time] Both press Undo
- **GIVEN** a game with two moves
- **WHEN** `Ana` and `Bo` both click "Undo" before hearing of the other's
- **THEN** only the second move is undone, and neither sees the message of `online.own`

#### Scenario: [online.undo#overtaken] A move comes first
- **GIVEN** one move, of stand `A`
- **WHEN** `Bo` moves stand `B`, and `Ana` clicks "Undo" before hearing of that
- **THEN** both moves stay, and `Ana` sees the message of `online.own`

### Requirement: [online.players] Two people edit the players
A `players.set` SHALL be refused when the game's players aren't the ones its sender was shown when they began editing.
The sender sees "Someone else changed the players. Open the dialog again." and nothing of what they entered is applied.

#### Scenario: [online.players#both] Two names
- **GIVEN** `Ana` and `Bo` both have the "Players" dialog open
- **WHEN** `Ana` renames "Player 1" to "Ann" and saves, and then `Bo` renames "Player 2" to "Bob" and saves
- **THEN** the players are "Ann" and "Player 2" on both tables, and `Bo` sees the message

#### Scenario: [online.players#other-change] Another kind of change
- **GIVEN** `Bo` has the "Players" dialog open
- **WHEN** `Ana` moves a stand, and `Bo` renames "Player 2" to "Bob" and saves
- **THEN** the second player is "Bob" on both tables

### Requirement: [online.interrupt] Changes under one's hands
When another player's step moves, turns or removes anything that the player is dragging or turning, the drag or turn
SHALL end with nothing applied. Other steps don't disturb it. A dialog about a unit or terrain piece that is gone
closes.

#### Scenario: [online.interrupt#same] The same unit
- **GIVEN** `Ana` is dragging unit `U`
- **WHEN** `Bo`'s move of `U` arrives, and `Ana` then releases the button
- **THEN** `U` is where `Bo` put it on both tables, and `Ana` applied no command

#### Scenario: [online.interrupt#another] Another unit
- **GIVEN** `Ana` is dragging unit `U`
- **WHEN** `Bo`'s move of unit `V` arrives, and `Ana` then releases the button
- **THEN** both units are where they were put, on both tables

#### Scenario: [online.interrupt#dialog] A dialog about a unit that is gone
- **GIVEN** `Ana` has the "Rename" dialog open for unit `U`
- **WHEN** `Bo` deletes `U`
- **THEN** the dialog closes and no command is applied

### Requirement: [online.dice] Everyone sees the dice
A roll or reroll SHALL tumble (`dice.tumble`) on every open table, onto the same faces. It tumbles once on the roller's
own. Rolls that a table catches up on, on opening or reconnecting, are shown at rest.

#### Scenario: [online.dice#both] A roll
- **GIVEN** `Ana` and `Bo` at the same table
- **WHEN** `Ana` rolls three D6
- **THEN** three dice tumble once on each table and rest on the same faces

#### Scenario: [online.dice#late] Opening the table later
- **WHEN** `Cy`, in the same Generic game, opens the table after that roll
- **THEN** the three dice are at rest on those faces from the first frame

#### Scenario: [online.dice#meanwhile] A move during a tumble
- **GIVEN** `Ana`'s roll of three D6, 300 ms ago
- **WHEN** `Bo`'s move of a stand arrives
- **THEN** the dice keep tumbling on `Ana`'s table until 1200 ms after the roll

### Requirement: [online.presence] Who is connected
The table SHALL show, in the bottom left corner of the 3D view, a list labelled "Players in this game" with the
username of each player of the game, in the order they joined, each marked "connected" or "away", and "(you)" after
one's own. A player is connected while any of their tabs has the table. It follows arrivals and closed tabs within 2
seconds, and a connection that just goes silent within 30.

#### Scenario: [online.presence#arrive] Arriving and going
- **GIVEN** `Ana` at the table of a game that `Bo` is in
- **WHEN** `Bo` opens the table in two tabs, closes one, and then closes the other
- **THEN** `Ana`'s list read "Ana (you)" connected and "Bo" away, then `Bo` connected until the second tab closed, and
  then away

#### Scenario: [online.presence#silent] The network is gone
- **GIVEN** `Ana` and `Bo` at the table
- **WHEN** `Bo`'s computer stops answering without closing the connection
- **THEN** within 30 seconds `Ana`'s list shows `Bo` as away

#### Scenario: [online.presence#joins] Someone joins or leaves the game
- **GIVEN** `Ana` at the table of a Generic game for 3
- **WHEN** `Bo` joins the game, and later leaves it
- **THEN** `Ana`'s list gains `Bo` as away, and later loses them, each within 2 seconds

### Requirement: [online.disconnected] No changes while disconnected
While the table has no connection it SHALL read "Reconnecting… You can look around, but not change the table."
Anything that would change the game changes nothing: drags and turns don't start, one in progress ends with nothing
applied, and "Undo" and "Redo" are disabled. The camera, selecting and measuring still work. A connection that goes
silent counts as lost within 30 seconds.

#### Scenario: [online.disconnected#view-only] The connection drops
- **GIVEN** `Ana` at a table with a stand at (0, 0) and one applied move
- **WHEN** the connection drops, and they drag the stand, press Delete with it selected, pan, and measure
- **THEN** the message shows, the stand stays, "Undo" and "Redo" are disabled, the camera moves and the ruler measures

#### Scenario: [online.disconnected#mid-drag] During a drag
- **GIVEN** `Ana` is dragging a unit
- **WHEN** the connection drops and comes back, and they release the button
- **THEN** the unit is where it was before the drag, and no command was applied

### Requirement: [online.reconnect] Reconnecting and catching up
A table without a connection SHALL try again by itself, at least every 10 seconds, until it connects. It then shows
every step it missed, in order and each once, sends its own unanswered changes again, and can be changed again. The
camera and the selection stay as they were, except for what no longer exists.

#### Scenario: [online.reconnect#missed] What was missed
- **GIVEN** `Ana`'s connection dropped after step 3
- **WHEN** `Bo` applies steps 4 to 8, and the connection comes back
- **THEN** within 10 seconds `Ana`'s table shows step 8, without a reload, and the message is gone

#### Scenario: [online.reconnect#unsent] A change caught by the drop
- **GIVEN** `Ana` moved a stand, and the connection dropped before the server received it
- **WHEN** the connection comes back
- **THEN** the move becomes a step once, and shows on `Bo`'s table

### Requirement: [online.persist] A game goes on another day
Every step SHALL be stored before anyone is told that it was accepted. After everyone has gone, or the server has
restarted or been killed, opening the table shows the same state with the same undo and redo steps.

#### Scenario: [online.persist#restart] A restart
- **GIVEN** `Ana` and `Bo` at a table with five moves, two of them undone
- **WHEN** the server is stopped with SIGTERM and started again with the same database
- **THEN** it stopped within 5 seconds, and both tables reconnect by themselves and show three moves, with two to redo

#### Scenario: [online.persist#killed] Killed
- **GIVEN** `Ana` sees that their change was accepted as step 6
- **WHEN** the server is killed at once and started again
- **THEN** the game has step 6

### Requirement: [online.log] The log of who did what
The server SHALL store for each step its number, its ID, the command, or the command it undoes or redoes, when it was
accepted, whose it is, and the hash of the state it led to (`online.hash`). Undone and dropped commands stay in the log.
Leaving a game keeps the player's steps theirs; deleting an account leaves them in the log as a deleted player's.

#### Scenario: [online.log#undone] An undone move
- **WHEN** `Ana` moves a stand, `Bo` undoes it, and `Ana` moves it elsewhere
- **THEN** the log holds steps 1 to 3: `Ana`'s move, `Bo`'s undo of step 1, and `Ana`'s second move

#### Scenario: [online.log#deleted] A deleted account
- **GIVEN** a game with steps of `Ana` and `Bo`
- **WHEN** `Ana` deletes their account, and `Bo` opens the table
- **THEN** the table is as it was, `Ana`'s steps have no player, and no row of the log holds `Ana`'s ID, address or
  username

### Requirement: [online.hash] Everyone has the same table
The server SHALL send with each step a hash of the resulting state's canonical text (`state.canonical`). A table
compares it with its own state after that step, leaving out its unanswered changes. If they differ, or it can't apply
the step, it loads the whole game from the server again. If that doesn't match either, it reads "This page is out of date. Reload it to go on." with a "Reload" button, and
can't be changed.

#### Scenario: [online.hash#equal] Equal states, equal hashes
- **WHEN** the state of `state.model#example` is hashed in Node and in the browser, and then with its stand 1 mm further
- **THEN** the first two hashes are equal, and the third differs

#### Scenario: [online.hash#simultaneous] Two units added at the same time
- **GIVEN** `Ana` and `Bo` at the same table
- **WHEN** each adds a unit in a different place before hearing of the other's, and `Bo`'s becomes step 1
- **THEN** both units stay on both tables, neither table loads the game again or shows a message, and both end with the
  same text for the state

#### Scenario: [online.hash#repaired] A table that went wrong
- **GIVEN** `Bo`'s table, made to show a stand 1 mm from where the server has it
- **WHEN** `Ana` moves another stand
- **THEN** `Bo`'s table shows the server's state, with no message

#### Scenario: [online.hash#outdated] An old page
- **GIVEN** a page whose code gives another result for a command than the server's
- **WHEN** that command becomes a step
- **THEN** the page reads "This page is out of date. Reload it to go on.", and dragging a stand changes nothing

### Requirement: [online.rules-change] Old games after an update
The server SHALL keep each game's current state besides its log. When it opens a game whose log no longer replays to
that state, or can't be replayed, the table SHALL show the kept state, with nothing to undo or redo before it. The log
keeps its earlier steps, new ones go on from the last number, and the server prints the game's ID once.

#### Scenario: [online.rules-change#differs] Another result
- **GIVEN** a stored game with 4 steps, whose log replays to another state than the kept one
- **WHEN** the server starts and `Ana` opens the table, and then moves a stand
- **THEN** the table showed the kept state with "Undo" and "Redo" disabled, and the move is step 5 and can be undone
- **AND** the log still holds steps 1 to 4

#### Scenario: [online.rules-change#again] Opened again
- **GIVEN** that game, after step 5
- **WHEN** the server is restarted and the table is opened
- **THEN** it shows the state after step 5, and one undo gives the state kept after step 4

### Requirement: [online.menu] The Game menu at a shared table
At a shared table the "Game" menu SHALL have no "New game" or "Load game…", Ctrl+O (Cmd+O) changes nothing, and "Game
page" comes before "Home" and opens `/games/<id>`. `result.menu` adds items for finishing the game. "Save game"
downloads a copy (`file.save`), which `/play` can load. Leaving the table asks nothing.

#### Scenario: [online.menu#items] Its items
- **GIVEN** `Ana` at the table of a Generic game that nobody else has joined
- **WHEN** the "Game" menu is opened
- **THEN** it reads "Save game", "Players…", "Table", "Units", "Theme", "Game page" and "Home"

#### Scenario: [online.menu#copy] A copy to play alone
- **GIVEN** a shared table with two moves, one of them undone
- **WHEN** "Save game" is chosen, and the file is loaded at `/play`
- **THEN** `/play` shows the same state, with one step to undo and one to redo

### Requirement: [online.solo-apart] The solo game stays as it was
A shared table SHALL neither read nor write the autosaved game (`autosave.storage`).

#### Scenario: [online.solo-apart#autosave] Back to solo
- **GIVEN** a solo game at `/play` whose stand was moved to (100, 0)
- **WHEN** a shared table is opened and changed in the same browser, and `/play` is then opened
- **THEN** the stand is at (100, 0), and "Undo" is enabled

### Requirement: [online.size] Changes that are too large
The server SHALL refuse a message of more than 1 MB and close that connection, without affecting any other.

#### Scenario: [online.size#refused] Two megabytes
- **GIVEN** `Ana` and `Bo` connected to the same table
- **WHEN** a 2 MB message is sent over `Ana`'s connection
- **THEN** that connection closes, no step is stored, and `Bo`'s next move is accepted

### Requirement: [online.draw] The server draws the dice
At a shared table the server SHALL draw every roll and reroll (`dice.draw`), of the Dice panel, the "Terrain card" dialog
and the "Set up battle" wizard alike. The browser sends only the kinds of dice and the target, or which dice to reroll.
The server refuses a `dice.roll` or `dice.reroll` command from a browser. A request that it receives again
(`online.once`) isn't drawn again.

#### Scenario: [online.draw#roll] A roll
- **GIVEN** `Ana` and `Bo` at the same new Generic game, and a server whose random source always returns 2
- **WHEN** `Ana` asks for three D6s and a Scatter die with target 5
- **THEN** step 1 is a `dice.roll` of three D6s showing 3 and a Scatter die showing face 3 with heading 2, in that order,
  with target 5 and seed 2, and both receive it

#### Scenario: [online.draw#reroll] A reroll
- **GIVEN** a shared game whose latest roll is D6s showing 1, 4, 2 and 6, with target 4, and a server whose random source
  then returns 0, 11 and 5
- **WHEN** `Ana` asks to reroll the failed dice
- **THEN** the next step is a `dice.reroll` of `failed` with faces 1 and 6 and seed 5

#### Scenario: [online.draw#chosen-faces] Faces chosen by a browser
- **GIVEN** a shared game whose latest roll is one D6 showing 1, with target 4
- **WHEN** the server is sent a `dice.roll` command of one D6 showing 6, and then a `dice.reroll` command of `failed` with
  face 6
- **THEN** it refuses both, the game has no new steps, and other players receive nothing

#### Scenario: [online.draw#limits] Requests that aren't valid
- **WHEN** the server is asked for a roll of no dice, of 51 D6s, and of one D6 with target 7
- **THEN** it refuses all three, and the game has no steps

#### Scenario: [online.draw#resent] The answer got lost
- **GIVEN** `Ana`'s roll of three D6s became step 1 and the connection dropped before any answer arrived, and the server's
  random source would give other faces next
- **WHEN** the table reconnects and asks again
- **THEN** the game has one roll, with the faces of step 1, on every table

#### Scenario: [online.draw#older] A game from before this change
- **GIVEN** a stored game whose steps 1 and 2 are a `dice.roll` and a `dice.reroll` that a browser drew
- **WHEN** the server is updated and `Ana` opens the table
- **THEN** it shows both rolls with the same faces, and "Undo" is enabled

### Requirement: [online.roll-wait] Waiting for the dice
From asking for a roll until it arrives or is refused, a table SHALL keep showing the rolls it has, with every button
that rolls, "Undo", "Redo" and the keys of those two off. After 1 second it reads "Rolling…" in the Dice panel and in the
dialog that asked. Other changes work meanwhile. A roll whose request was lost with the connection is asked for again
after reconnecting.

#### Scenario: [online.roll-wait#slow] A slow server
- **GIVEN** `Ana` at a table whose latest roll is D6s showing 2 and 5, with target 4, the Dice panel open, and a server
  that takes 2 seconds to answer
- **WHEN** they click "Roll"
- **THEN** at once "Roll", "Reroll failed", "Reroll successes", "Roll again", "Undo" and "Redo" are disabled, and the
  tray and the log still show that latest roll
- **AND** the panel reads "Rolling…" after 1 second and not before
- **AND** when the roll arrives its dice tumble, "Rolling…" is gone, and "Roll", "Roll again" and "Undo" are enabled

#### Scenario: [online.roll-wait#quick] A quick server
- **GIVEN** a server that answers within 200 ms
- **WHEN** `Ana` clicks "Roll"
- **THEN** the dice tumble, and "Rolling…" was never shown

#### Scenario: [online.roll-wait#keys] Ctrl+Z
- **GIVEN** `Ana` moved a stand to (100, 0) and then asked for a roll that hasn't arrived
- **WHEN** they press Ctrl+Z
- **THEN** the stand stays at (100, 0), and nothing is undone when the roll arrives

#### Scenario: [online.roll-wait#move] A move meanwhile
- **GIVEN** a stand at (0, 0), and `Ana`'s first roll not yet answered
- **WHEN** they drag the stand to (300, 0)
- **THEN** it is there by the next rendered frame, the roll becomes step 1 and the move step 2, and both stay

#### Scenario: [online.roll-wait#other-roll] Someone else's roll arrives first
- **GIVEN** `Ana`'s roll of two D6s not yet answered
- **WHEN** `Bo`'s roll of three D6s arrives, and then `Ana`'s
- **THEN** after the first `Ana`'s table shows `Bo`'s three dice and "Roll" is still disabled
- **AND** after the second it shows `Ana`'s two dice and "Roll" is enabled

#### Scenario: [online.roll-wait#dropped] The request got lost
- **GIVEN** `Ana` asked for a roll, and the connection dropped before the server received it
- **WHEN** the connection comes back
- **THEN** the roll becomes one step, both tables show the same faces, and "Roll" is enabled on `Ana`'s

### Requirement: [online.reroll] A reroll is of the roll one saw
The server SHALL refuse a reroll when the game's rolls aren't the ones its player was shown when asking, because a roll,
or the undo or redo of one, came first. Nothing is rerolled, and only that player sees "Someone else rolled first. Nothing
was rerolled." Changes that aren't rolls don't matter.

#### Scenario: [online.reroll#both] Both reroll
- **GIVEN** `Ana` and `Bo` at a table whose latest roll is D6s showing 1, 1 and 6, with target 4
- **WHEN** both click "Reroll failed" before hearing of the other's, and `Ana`'s request arrives first
- **THEN** the game has one new roll, a reroll of two dice, on both tables
- **AND** `Bo` sees the message once, `Ana` sees none, and `Bo`'s "Roll" is enabled

#### Scenario: [online.reroll#undone] The roll is undone first
- **GIVEN** a table with two rolls, each with a failed die
- **WHEN** `Bo` undoes the second, and `Ana` clicks "Reroll failed" before hearing of that
- **THEN** the game has one roll, and `Ana` sees the message

#### Scenario: [online.reroll#move] A move comes first
- **GIVEN** a table whose latest roll has one failed die
- **WHEN** `Bo` moves a stand, and `Ana` clicks "Reroll failed" before hearing of that
- **THEN** the move and the reroll both stay, and `Ana` sees no message

### Requirement: [online.dialog-rolls] Dialogs that wait for their dice
While the "Set up battle" wizard waits for its roll, everything in it but "Cancel" and Escape SHALL be off. It goes on
with the faces of the roll it asked for, whatever else was rolled. Cancelled meanwhile, its roll still joins the log, and
nothing else happens. A card drawn in the "Terrain card" dialog becomes the current card when its dice arrive, even if the
dialog was closed.

#### Scenario: [online.dialog-rolls#wait] The wizard waits
- **GIVEN** `Ana` in the wizard at "Topography" with every field answered, and a server that takes 2 seconds to answer
- **WHEN** they click "Roll"
- **THEN** every field and button of the wizard except "Cancel" is disabled, and it reads "Rolling…" after 1 second
- **AND** when the roll arrives the step shows its two dice and both scores

#### Scenario: [online.dialog-rolls#own] Someone else rolls in between
- **GIVEN** `Ana`'s wizard at "Terrain score", waiting for its roll
- **WHEN** `Bo`'s roll of two D6s showing 6 and 6 arrives, and then the wizard's, showing 1 and 2
- **THEN** the wizard's score is 3

#### Scenario: [online.dialog-rolls#cancelled] Cancelled while waiting
- **GIVEN** `Ana`'s wizard at "Card", waiting for its draw, and no current card
- **WHEN** they click "Cancel", and the roll then arrives
- **THEN** the log has the roll, the "Terrain card" dialog reads "No card drawn yet.", and no terrain was added

#### Scenario: [online.dialog-rolls#card] The card dialog closed
- **GIVEN** `Ana` clicked "Draw a card" in the "Terrain card" dialog and closed it before the dice arrived
- **WHEN** they arrive, showing 1 and 1, and the dialog is opened again
- **THEN** it shows card 1
