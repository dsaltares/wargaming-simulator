# Spec Delta

## MODIFIED Requirements

### Requirement: [online.open] The table of an online game
`/games/<id>/table` SHALL show the toolbar and the 3D view with the game's table, to the game's players, whether or not
anyone else has joined or is there, except while the game is in its room (`room.table`). Anyone else with an account and a username is sent to `/games/<id>`; without such a
game it reads "Game not found", with a link to `/games`. Until the table arrives it reads "Opening the table…".

#### Scenario: [online.open#alone] Alone in a new game
- **GIVEN** the Generic game that `Ana` has just created
- **WHEN** they click "Open table" on its page
- **THEN** `/games/<id>/table` shows the toolbar and a 1829 × 1219 mm table with one stand at (0, 0)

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
same IDs. The table of a game that had a room starts as `room.start` says instead.

#### Scenario: [online.start#same] The same for both
- **GIVEN** a Generic game with `Ana` and `Bo`, whose table nobody has opened
- **WHEN** both open it at the same time
- **THEN** both show one stand at (0, 0), and the two game states encode to the same text

#### Scenario: [online.start#older] A game from before tables
- **GIVEN** a database from before this change with a Triumph! game of `Ana`
- **WHEN** the server is updated and `Ana` opens the game's table
- **THEN** it is a new Triumph! game

### Requirement: [online.draw] The server draws the dice
At a shared table the server SHALL draw every roll and reroll (`dice.draw`), of the Dice panel, the "Terrain card" dialog
and the "Set up battle" wizard alike. The browser sends only the kinds of dice and the target, or which dice to reroll.
The server refuses a `dice.roll`, `dice.reroll` or `setup.roll` command from a browser. A request that it receives again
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

### Requirement: [online.dialog-rolls] Dialogs that wait for their dice
While a player's roll for the "Set up battle" wizard is on its way, everything in their wizard but "Hide" SHALL be off. The
roll joins the log and the setup in one step (`prep.roll`), whatever else was rolled. A card drawn in the "Terrain card" dialog
becomes the current card when its dice arrive, even if the dialog was closed.

#### Scenario: [online.dialog-rolls#wait] The wizard waits
- **GIVEN** `Ana` in the wizard at "Topography" with every field answered, and a server that takes 2 seconds to answer
- **WHEN** they click "Roll"
- **THEN** every field and button of `Ana`'s wizard except "Hide" is disabled, and it reads "Rolling…" after 1 second
- **AND** when the roll arrives the step shows its two dice and both scores

#### Scenario: [online.dialog-rolls#own] Someone else rolls in between
- **GIVEN** `Ana`'s wizard at "Terrain score", waiting for its roll
- **WHEN** `Bo`'s roll of two D6s showing 6 and 6 arrives, and then the wizard's, showing 1 and 2
- **THEN** the wizard's score is 3

#### Scenario: [online.dialog-rolls#cancelled] Cancelled while waiting
- **GIVEN** `Ana`'s wizard at "Card", waiting for its draw, which the server hasn't received
- **WHEN** `Bo` clicks "End setup", and the server then receives `Ana`'s draw
- **THEN** the draw is refused, the log has no roll for it, the wizard is gone from both tables, and no terrain was added

#### Scenario: [online.dialog-rolls#card] The card dialog closed
- **GIVEN** `Ana` clicked "Draw a card" in the "Terrain card" dialog and closed it before the dice arrived
- **WHEN** they arrive, showing 1 and 1, and the dialog is opened again
- **THEN** it shows card 1
