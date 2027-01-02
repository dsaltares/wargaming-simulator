# Spec Delta

## ADDED Requirements

### Requirement: [live.drag] Others see a drag while it happens
While a player at a shared table drags, turns or wheels stands, loose tokens or terrain pieces, every other open table of
the game SHALL draw them where that player's table does, within 500 ms on a working connection. Until the release the
game stays as it is: no step is made, and nothing is stored.

#### Scenario: [live.drag#move] A drag in progress
- **GIVEN** `Ana` and `Bo` at the same table, with a stand at (0, 0)
- **WHEN** `Ana` drags it from its centre to the screen point over (150, 50), and still holds the button
- **THEN** within 500 ms `Bo`'s table draws it centred at (150, 50) within 2 mm
- **AND** in both game states it is at (0, 0), the game has no steps, and "Undo" is disabled on both tables

#### Scenario: [live.drag#wheel] A wheel in progress
- **GIVEN** `Ana` and `Bo` at a table with only the rank of `state.wheel-units#right`
- **WHEN** `Ana` makes the drag of `wheel.swing#right`, and still holds the button
- **THEN** `Bo`'s table draws `A`, `B` and `C` at (50, 75), (50, 50) and (50, 25), each facing 900

#### Scenario: [live.drag#turn] A turn in progress
- **GIVEN** `Ana` and `Bo` at a table with a stand at (0, 0) facing 0
- **WHEN** `Ana` drags its rotate handle to the screen point over (-100, 0), and still holds the button
- **THEN** `Bo`'s table draws the stand at (0, 0) facing 900

#### Scenario: [live.drag#terrain] Terrain pieces
- **GIVEN** `Ana` and `Bo` at a table with a `house` at (0, 0) facing 0, and `Bo` not in terrain mode
- **WHEN** `Ana` drags it to (100, 50) and holds, presses Escape, and then drags its rotate handle until it is drawn facing
  900
- **THEN** `Bo`'s table draws it at (100, 50) facing 0, then at (0, 0) facing 0, and then at (0, 0) facing 900

#### Scenario: [live.drag#token] Loose tokens
- **GIVEN** `Ana` and `Bo` at a table with loose tokens at (-100, 0) and (-100, 50), both selected by `Ana`
- **WHEN** `Ana` drags the first by (30, 0), and still holds the button
- **THEN** `Bo`'s table draws them at (-70, 0) and (-70, 50)

#### Scenario: [live.drag#swap] A stand lifted out of its regiment
- **GIVEN** `Ana` and `Bo` at a table with the 7-stand regiment of `state.close-order#layout`
- **WHEN** `Ana` drags `S1` with Alt held (`drag.swap`) to the screen point over `S2`'s centre, and still holds the button
- **THEN** `Bo`'s table draws `S1` centred where `S2` is, within 2 mm, and `S2` in its place

#### Scenario: [live.drag#late] Opening the table during a drag
- **GIVEN** `Ana` holds a stand from (0, 0) at (150, 50), without moving the pointer
- **WHEN** `Bo` opens the table
- **THEN** within 500 ms of its opening it draws the stand at (150, 50)

#### Scenario: [live.drag#two-tabs] Another tab of the same player
- **GIVEN** `Ana` has the table open in two tabs
- **WHEN** they drag a stand from (0, 0) to (150, 50) in the first, and still hold the button
- **THEN** the second draws it at (150, 50)

### Requirement: [live.rate] How often a drag is sent
While a drag moves, its table SHALL send where it is at least 10 and at most 40 times a second, always ending with the
last place. Nothing is sent while nothing moves. A table that can't keep up is sent the latest place only, not every
place in between, and doesn't slow the others down.

#### Scenario: [live.rate#steady] One second of moving
- **GIVEN** a clock controlled by the test
- **WHEN** a dragged stand's place changes every 10 ms for 1 second, ending at (100, 0), and then not for 1 second
- **THEN** between 10 and 41 messages were sent, the last has the stand at (100, 0), and none was sent in the last 900 ms

#### Scenario: [live.rate#slow] A table that can't keep up
- **GIVEN** `Ana`, `Bo` and `Cy` at the same table, and more waiting to go out to `Bo` than the connection can take
- **WHEN** the server receives 100 places of `Ana`'s drag, and `Bo`'s connection then catches up
- **THEN** of those 100 places `Bo` is sent only the last, and `Cy` had received the last before `Bo` caught up

### Requirement: [live.feedback] Who moves it, and how far
While a table draws another player's drag, a label beside the piece SHALL have that player's username. Where their own
table shows ghosts with a move line (`drag.distance`) or a wheel's arc (`wheel.feedback`), this table shows the same,
and the label adds the distance in this table's units, as in `Ana 3.9"`. The label is where the move or wheel label would
be, and otherwise over the grabbed piece or the first turned stand. Contact lines, handles and selections aren't shown.

#### Scenario: [live.feedback#distance] Each in their own units
- **GIVEN** `Ana`, `Bo` and `Cy` at the same table with a stand at (0, 0), `Bo` with Inches and `Cy` with Centimetres
- **WHEN** `Ana` drags it from its centre to the screen point over (60, 80), and still holds the button
- **THEN** `Bo`'s and `Cy`'s tables show a ghost at (0, 0), a line from (0, 0) to (60, 80), each end within 2 mm, and a label
  anchored at (60, 80)
- **AND** the label reads `Ana 3.9"` on `Bo`'s table and `Ana 10.0 cm` on `Cy`'s, within 0.1 of the unit

#### Scenario: [live.feedback#wheel] A wheel's arc
- **GIVEN** the drag of `live.drag#wheel`, and `Bo` with Inches
- **WHEN** `Bo`'s table draws it
- **THEN** it shows three ghosts at the stands' starts, an arc centred at (62.5, 12.5) from (-12.5, 12.5) to (62.5, 87.5), each
  within 1 mm, and the label `Ana 4.6"` anchored at (62.5, 87.5)

#### Scenario: [live.feedback#name-only] Without a distance
- **GIVEN** in turn the drags of `live.drag#turn`, `live.drag#terrain`, `live.drag#token` and `live.drag#swap`
- **WHEN** `Bo`'s table draws each
- **THEN** the label reads `Ana` each time, and no ghost, line or arc is shown

#### Scenario: [live.feedback#two] Two at the same time
- **GIVEN** `Ana`, `Bo` and `Cy` at the same table with stands `A` and `B`
- **WHEN** `Ana` drags `A` and `Bo` drags `B` at the same time
- **THEN** `Cy`'s table draws both where they are held, with one label starting with `Ana` and one with `Bo`

#### Scenario: [live.feedback#click] A click isn't a drag
- **GIVEN** `Ana` and `Bo` at the same table with a stand at (0, 0)
- **WHEN** `Ana` presses on the stand and releases without moving
- **THEN** `Bo`'s table never shows a label, a ghost or a line

### Requirement: [live.end] How a drag ends on the other tables
On release, the other tables SHALL drop the label, ghosts and line or arc, and keep the pieces where they were dropped
until the step arrives, never drawing them back at their start in between. When nothing is applied (Escape, an
interrupted drag), when the change is refused, or when the connection of whoever drags ends, the pieces are drawn where the
game has them, within 500 ms of the server hearing of it.

#### Scenario: [live.end#release] Released
- **GIVEN** a server that takes 2 seconds to apply a change, and `Ana`'s drag of a stand from (0, 0), drawn at (150, 50) on
  `Bo`'s table
- **WHEN** `Ana` releases the button
- **THEN** the label, ghost and line are gone from `Bo`'s table within 500 ms
- **AND** in every frame until the step arrives, and after it, the stand is drawn at (150, 50) within 2 mm

#### Scenario: [live.end#again] Grabbed again at once
- **GIVEN** the release of `live.end#release`, not yet applied
- **WHEN** `Ana` drags the same stand on to (300, 50), and the step of the first drag then arrives
- **THEN** `Bo`'s table draws it from (150, 50) on to (300, 50), and never at (0, 0) or beyond (300, 50)

#### Scenario: [live.end#escape] Cancelled
- **GIVEN** `Ana`'s drag of a stand from (0, 0), drawn at (150, 50) on `Bo`'s table
- **WHEN** `Ana` presses Escape
- **THEN** within 500 ms `Bo`'s table draws it at (0, 0), without label, ghost or line, and the game has no steps

#### Scenario: [live.end#refused] The change is refused
- **GIVEN** `Ana`, `Bo` and `Cy` at a table with units `U` and `V`, and `Ana` dragging both
- **WHEN** `Bo` deletes `V`, and `Ana` releases before hearing of it
- **THEN** `Cy`'s table ends with `U` drawn where the game has it, which is where it started, and without `V`

#### Scenario: [live.end#closed] The tab is closed
- **GIVEN** `Ana`'s drag of a stand from (0, 0), drawn at (150, 50) on `Bo`'s table
- **WHEN** `Ana`'s tab is closed
- **THEN** within 2 seconds `Bo`'s table draws it at (0, 0), without label, ghost or line

#### Scenario: [live.end#watcher] The watcher loses the connection
- **GIVEN** `Ana`'s drag of a stand from (0, 0), drawn at (150, 50) on `Bo`'s table
- **WHEN** `Bo`'s connection drops, and comes back while `Ana` still holds the stand there
- **THEN** `Bo`'s table draws it at (0, 0) while it reads "Reconnecting…", and at (150, 50) again after

### Requirement: [live.apart] A preview is only drawn
Another player's drag SHALL change nothing but what is drawn. The camera and the selection stay. Moves, contact,
measuring, outlines of covered and out-of-coherency stands, and saved files go by where the game has the pieces. The
pointer finds a piece where it is drawn, and a drag of it starts from where the game has it.

#### Scenario: [live.apart#view] Camera and selection
- **GIVEN** `Ana` and `Bo` at the same table, `Bo` with unit `V` selected
- **WHEN** `Ana` drags unit `U` across the table and past the edge of what `Bo` sees
- **THEN** `Bo`'s camera hasn't moved, and only `V` is selected on `Bo`'s table

#### Scenario: [live.apart#contact] Moving to where a preview is
- **GIVEN** `Ana` and `Bo` at the same table, with 25 × 25 mm stands `A` at (0, 0) and `B` at (-200, 0), "Snap" off, and `Ana`
  holding `A` at (150, 50)
- **WHEN** `Bo` drags `B` to (150, 50) and releases it
- **THEN** `B` is at (150, 50) within 2 mm on both tables, and `Ana` is still dragging `A`

#### Scenario: [live.apart#save] Saving during a drag
- **GIVEN** `Ana` holding a stand from (0, 0) at (150, 50)
- **WHEN** `Bo` chooses "Save game"
- **THEN** the file has the stand at (0, 0)

### Requirement: [live.same] Two players drag the same piece
A piece that a player is dragging or turning themselves SHALL be drawn on their table by their own drag only, with no
label for it. When two others hold the same piece, a table draws it, with one label, for the one who began first, until
that drag ends. The first release ends the other drag (`online.interrupt`).

#### Scenario: [live.same#own] One's own drag comes first
- **GIVEN** `Ana` holds unit `U`, with one stand at (0, 0), at (150, 50), drawn there on `Bo`'s table
- **WHEN** `Bo` presses on `U` where it is drawn, moves the pointer by (0, 100) on the table, and holds
- **THEN** `Bo`'s table draws `U` at (0, 100) within 2 mm with no label naming `Ana`, and `Ana`'s table draws it at (150, 50)
  with no label naming `Bo`

#### Scenario: [live.same#third] What a third player sees
- **GIVEN** the drags of `live.same#own`, and `Cy` at the same table
- **WHEN** both move, and `Ana` then presses Escape
- **THEN** `Cy`'s table drew `U` only where `Ana` held it, and then where `Bo` holds it

#### Scenario: [live.same#release] The first release wins
- **GIVEN** the drags of `live.same#own`
- **WHEN** `Bo` releases
- **THEN** both tables end with `U` at (0, 100) within 2 mm, `Ana`'s drag has ended, and the game has one step

### Requirement: [live.access] Who sends and sees drags
The server SHALL accept a drag only over a connection that has the game's table open, and send it only to the other
connections that have. One that isn't valid, or is of a finished game, is dropped without closing the connection. Nothing
about drags is stored or logged.

#### Scenario: [live.access#visitor] Not in the game
- **GIVEN** `Ana` and `Bo` at the table of a game that `Cy` isn't in
- **WHEN** `Cy`, signed in, sends the server a drag for that game, and `Ana` then drags a stand
- **THEN** `Ana` and `Bo` receive nothing of `Cy`'s, and `Cy` receives nothing of `Ana`'s

#### Scenario: [live.access#left] After leaving
- **GIVEN** `Bo` has the table open in one tab and leaves the game in another
- **WHEN** `Ana` then drags a stand
- **THEN** `Bo`'s connection receives nothing about it

#### Scenario: [live.access#invalid] Not valid
- **GIVEN** `Ana` and `Bo` at the same table
- **WHEN** `Ana`'s connection sends a drag with a stand at `"here"`, and then a valid one
- **THEN** `Bo` receives only the second

#### Scenario: [live.access#unknown] A piece that isn't there
- **GIVEN** `Ana` and `Bo` at the same table with a stand at (0, 0)
- **WHEN** a drag arrives at `Bo`'s table that holds an unknown stand, and the one at (0, 0) at (150, 50)
- **THEN** it draws the known one at (150, 50), and goes on working

#### Scenario: [live.access#finished] A finished game
- **GIVEN** `Ana` holds a stand from (0, 0) at (150, 50), drawn there on `Bo`'s table
- **WHEN** `Bo` finishes the game, and a modified page of `Ana`'s goes on sending the drag
- **THEN** `Bo`'s table draws the stand at (0, 0), and receives no more drags
