# players Specification

## Purpose

The players of a game: their names and colours, which units are whose, and the controls to change
both.

## Requirements

### Requirement: [player.state] The game's players
A game SHALL have 1 to 8 players, in order: a list `players`, after `deployment` and before `game`,
of `{ seat, name, colour, faction? }`. `seat`, a whole number from 1 to 8, identifies the player;
`name` is as a unit's (`state.unit-shape`); `colour` is an ID of `player.colours`; `faction` is as in
`faction.state`. No two players share a seat, a name or a colour. Decoding text that breaks this fails
with `invalid-shape` at the offending path, for a repeat the later player's field.

#### Scenario: [player.state#json] Three players as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"players":[{"seat":2,"name":"Ann","colour":"green"},{"seat":1,"name":"Bo","colour":"red"},{"seat":8,"name":"Cy","colour":"grey"}]`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [player.state#order] Before the pack
- **WHEN** that JSON with `,"game":"triumph"` added after `players` is decoded and encoded again
- **THEN** it encodes back to exactly the same text

#### Scenario: [player.state#invalid] Invalid players
- **WHEN** the second of the three players is changed, in turn, to have `"seat":9`, `"seat":2`,
  `"name":" Bo"`, `"name":"Ann"`, `"colour":"mauve"` and `"colour":"green"`, and the text is decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `players.1.seat`,
  `players.1.seat`, `players.1.name`, `players.1.name`, `players.1.colour` and `players.1.colour`

#### Scenario: [player.state#count] No players, or nine
- **WHEN** `players` is `[]`, and, separately, a list of nine players, and the text is decoded
- **THEN** each fails with the error code `invalid-shape`

### Requirement: [player.default] The default players
The default players SHALL be `{ seat: 1, name: "Player 1", colour: "red" }` and
`{ seat: 2, name: "Player 2", colour: "blue" }`, in that order. A game whose players are exactly these
has no `players` field, and any game without the field has these players. So do new games of either
pack, and games saved before players existed. Text that lists exactly the default players fails to
decode with `invalid-shape` at `players`.

#### Scenario: [player.default#new] New games of both packs
- **WHEN** a new Generic game and a new Triumph! game are created
- **THEN** each has the players "Player 1" in red and "Player 2" in blue, in that order
- **AND** neither state has a `players` field, and the Generic one encodes as `state.model#example`

#### Scenario: [player.default#explicit] The defaults written out
- **WHEN** the default-game JSON with
  `,"players":[{"seat":1,"name":"Player 1","colour":"red"},{"seat":2,"name":"Player 2","colour":"blue"}]`
  added after `rolls` is decoded as a game state
- **THEN** it fails with the error code `invalid-shape` and the path `players`

### Requirement: [player.colours] Eight player colours
There SHALL be exactly eight player colours, in this order, each with an ID, a name and a value:
`red` "Red" `#d64545`, `blue` "Blue" `#3d6fd6`, `green` "Green" `#2f8f4e`, `purple` "Purple"
`#8a4fbf`, `orange` "Orange" `#c8641a`, `pink` "Pink" `#cf4f92`, `brown` "Brown" `#7d5a3c` and `grey`
"Grey" `#6f757e`.

#### Scenario: [player.colours#list] The catalogue
- **WHEN** the player colours are listed
- **THEN** they are the eight above, in that order, with those names and values
- **AND** each has a contrast ratio of at least 3 with the front marker's colour (`player.marker`)

### Requirement: [player.unit] Every unit belongs to a player
Every unit SHALL belong to exactly one player of the game. A unit's optional `player` field, its last,
is its player's seat, from 2 to 8. A unit without the field belongs to the player in seat 1. Decoding
fails with `invalid-shape` at `units.<i>.player` for any other value, `1` included, and for a unit
whose seat no player has.

#### Scenario: [player.unit#json] A unit of the second player
- **WHEN** the default-game JSON of `state.model#example` with `,"player":2` added after the unit's
  `standIds` is decoded as a game state and encoded again
- **THEN** it encodes back to exactly the same text, and the unit belongs to "Player 2"

#### Scenario: [player.unit#tokens] After the tokens
- **WHEN** that JSON with `,"tokens":[{"kind":"pinned","count":1}],"player":2` there instead is
  decoded and encoded again
- **THEN** it encodes back to exactly the same text

#### Scenario: [player.unit#absent] A unit without the field
- **WHEN** the default-game JSON is decoded as a game state
- **THEN** its unit belongs to "Player 1"

#### Scenario: [player.unit#invalid] Seats that nobody has
- **WHEN** the unit's `player` is, in turn, 1, 3 and 9, and the text is decoded; and, separately, the
  unit has no `player` and `players` is `[{"seat":2,"name":"Ann","colour":"green"}]`
- **THEN** each fails with the error code `invalid-shape` and the path `units.0.player`

### Requirement: [player.commands] The player commands
The player commands SHALL be `players.set` `{ players }`, with `players` a list as in `player.state`,
the default players included, and `units.set-player` `{ unitIds, player }`, with `player` a seat from 1
to 8. Other args fail to decode with `invalid-shape` at the offending path.

#### Scenario: [player.commands#json] The commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"players.set","args":{"players":[{"seat":1,"name":"Player 1","colour":"red"},{"seat":2,"name":"Player 2","colour":"blue"}]}}`
  - `{"type":"units.set-player","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"player":1}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [player.commands#invalid] Invalid args
- **WHEN** the first text is decoded with its second player's colour `"red"`, and the second text with
  `"player":0`
- **THEN** each fails with the error code `invalid-shape`, at the paths `args.players.1.colour` and
  `args.player`

### Requirement: [player.set] Setting the players
Applying `players.set` SHALL replace the game's players with `args.players`, in that order. Every unit
keeps its seat, so it follows its player's new name and colour. It fails with `player-has-units`,
changing nothing, when a unit's seat isn't in the new list. Setting the current players succeeds with
an equal state.

#### Scenario: [player.set#replace] A third player and new names
- **GIVEN** a new Generic game
- **WHEN** `players.set` is applied with `{ seat: 1, name: "Ann", colour: "green" }`,
  `{ seat: 2, name: "Player 2", colour: "blue" }` and `{ seat: 3, name: "Cy", colour: "red" }`
- **THEN** the game has those three players in that order, and its unit belongs to "Ann"
- **AND** one undo gives back the default players and a state without a `players` field

#### Scenario: [player.set#default] Back to the default
- **GIVEN** the game of `player.set#replace` after the command
- **WHEN** `players.set` is applied with the default players
- **THEN** the state has no `players` field

#### Scenario: [player.set#has-units] Removing a player with units
- **GIVEN** a new Generic game, whose unit belongs to "Player 1"
- **WHEN** `players.set` is applied with only `{ seat: 2, name: "Player 2", colour: "blue" }`
- **THEN** it returns the error code `player-has-units` and the game is unchanged

### Requirement: [player.set-units] Giving units to a player
Applying `units.set-player` SHALL make every listed unit the player's in that seat. Nothing else about
the units or their stands changes, except generals (`troop.transfer-general`). It fails, changing
nothing, with `player-not-found` when no player has the seat, `unit-not-found` for an unknown unit,
and `invalid-unit-list` for an empty list or a repeated ID.

#### Scenario: [player.set-units#give] Over and back
- **GIVEN** a game with the default players and two units, both of "Player 1"
- **WHEN** `units.set-player` is applied to both units with seat 2, and then to the first with seat 1
- **THEN** after the first command both units have `player` 2, and after the second the first unit has
  no `player` field and the second still has 2
- **AND** no stand has moved

#### Scenario: [player.set-units#errors] Commands that fail
- **GIVEN** a new Generic game with its unit `U`
- **WHEN** `units.set-player` is applied to `U` with seat 3; to an unknown unit with seat 2; to no
  units with seat 2; and to `U` listed twice with seat 2
- **THEN** they return `player-not-found`, `unit-not-found`, `invalid-unit-list` and
  `invalid-unit-list` in turn, and the game is unchanged

### Requirement: [player.add-units] New units need a player of the game
`unit.add` and `table.paste` SHALL fail with `player-not-found`, changing nothing, when no player of
the game has the seat of a unit they add.

#### Scenario: [player.add-units#unknown] A seat nobody has
- **GIVEN** a new Generic game
- **WHEN** a one-stand unit with `player` 3 and a 25 × 25 mm stand at (300, 0) is added with
  `unit.add`, and, separately, with `table.paste`; and then with `player` 2 with `unit.add`
- **THEN** the first two return `player-not-found` and add nothing, and the last adds a unit of
  "Player 2"

### Requirement: [player.follow] Units keep their player
Every command other than `units.set-player` SHALL keep the player of every unit that stays in the
game. The units made by `unit.ungroup` belong to the old unit's player.

#### Scenario: [player.follow#moves] Moved, turned and renamed
- **GIVEN** a unit of "Player 2"
- **WHEN** it is moved by (100, 0), turned to facing 900 and renamed "Skinks"
- **THEN** it still belongs to "Player 2"

#### Scenario: [player.follow#ungroup] Ungrouping
- **GIVEN** the unit of `state.ungroup#regiment`, belonging to "Player 2"
- **WHEN** it is ungrouped into "Spearmen 1" and "Spearmen 2"
- **THEN** both belong to "Player 2"

### Requirement: [player.group] Groups are of one player
The unit made by `unit.group` SHALL belong to the player of the units its stands come from. Its args'
`unit` has no `player` field: one fails to decode with `invalid-shape` at `args.unit.player`. When the
stands come from units of different players, the command fails with `mixed-players`, changing nothing.

#### Scenario: [player.group#same] Two units of one player
- **GIVEN** two one-stand units of "Player 2"
- **WHEN** their stands are grouped into a skirmish unit
- **THEN** the new unit belongs to "Player 2"

#### Scenario: [player.group#mixed] Units of both players
- **GIVEN** a one-stand unit of "Player 1" and one of "Player 2"
- **WHEN** their stands are grouped into a skirmish unit
- **THEN** it returns the error code `mixed-players` and the game still has both units

#### Scenario: [player.group#args] A player in the args
- **WHEN** the `unit.group` text of `state.unit-commands#json` with `,"player":2` added after the
  unit's `standIds` is decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.unit.player`

### Requirement: [player.base-colour] Bases are in the player's colour
Every stand's base SHALL be drawn in the colour (`player.colours`) of its unit's player, in every
game, also while it is dragged or turned. It follows the game state by the next rendered frame.
Ghosts and outlines keep their own colours.

#### Scenario: [player.base-colour#both] Two players' stands
- **GIVEN** the app showing a game with stand `A` of "Player 1" and stand `B` of "Player 2"
- **WHEN** the next frame is rendered, and then `units.set-player` gives `A`'s unit to seat 2
- **THEN** `A`'s base is `#d64545` and `B`'s `#3d6fd6` at first, and both are `#3d6fd6` by the next
  rendered frame

#### Scenario: [player.base-colour#recolour] A player's new colour
- **GIVEN** the app showing a new Generic game
- **WHEN** `players.set` changes the colour of "Player 1" to `green`
- **THEN** the stand's base is `#2f8f4e` by the next rendered frame

### Requirement: [player.marker] The front marker is off-white
Every stand's front marker (`table.render`) SHALL be drawn in `#f4f1e8`, whatever its player's colour.

#### Scenario: [player.marker#colour] The same for both players
- **GIVEN** the app showing the game of `player.base-colour#both`
- **WHEN** the next frame is rendered
- **THEN** the front markers of `A` and `B` are both `#f4f1e8`

### Requirement: [player.add-field] The Player field of "Add unit"
The Player field of the "Add unit" dialog SHALL list the game's players by name, in order. It starts at
the player whose deployment step it is (`battle.card`), if any. Otherwise it starts at the player chosen
when "Add" was last clicked in this game, or at the first player when that was never clicked or the game
no longer has that player. A game that is created, loaded or restored from the autosave starts anew. The
units "Add" adds, camps included, belong to the chosen player.

#### Scenario: [player.add-field#remember] The last choice stays
- **GIVEN** a new Generic game with the "Add unit" dialog open
- **WHEN** Player is set to "Player 2" and "Add" is clicked, and the dialog is opened again
- **THEN** Player offered "Player 1" and "Player 2", in that order, and read "Player 1" at first
- **AND** the added unit belongs to "Player 2", and Player now reads "Player 2"
- **AND** after a new Triumph! game is created and the dialog is opened, it reads "Player 1"

#### Scenario: [player.add-field#cancel] Cancel isn't a choice
- **GIVEN** a new Generic game with the "Add unit" dialog open
- **WHEN** Player is set to "Player 2", "Cancel" is clicked and the dialog is opened again
- **THEN** Player reads "Player 1"

#### Scenario: [player.add-field#triumph] Troops and a camp
- **GIVEN** a new Triumph! game
- **WHEN** 3 stands of "Spear" are added for "Player 2", and then a "Camp" with Player left as it is
- **THEN** all four units belong to "Player 2"

#### Scenario: [player.add-field#deployment] A deployment step decides first
- **GIVEN** a Triumph! game at the deployment step `army` of "Player 2", in which "Player 1" was chosen
  when "Add" was last clicked
- **WHEN** "Add unit" is chosen in the "Add" menu; and, after "Cancel" and going to the step
  `first-turn`, is chosen again
- **THEN** Player reads "Player 2", and then "Player 1"

### Requirement: [player.paste] Whose a pasted unit is
A pasted unit SHALL belong to the player with the same seat as the copied one, or to the game's first
player when nobody has that seat.

#### Scenario: [player.paste#same] Pasted in the same game
- **GIVEN** a game with a unit of "Player 2", copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit belongs to "Player 2"

#### Scenario: [player.paste#missing] No such player
- **GIVEN** a unit of the player in seat 3 copied in a Generic game, and then a new Generic game whose
  players were set to seat 2, "Ann", and seat 1, "Bo", in that order
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit belongs to "Ann"

### Requirement: [player.menu] The "Player" submenu of the Edit menu
The "Edit" menu's "Player" submenu SHALL be enabled when at least one unit is selected and measure mode
is off; selected stands don't count. It lists the game's players by name, in order, and marks one when
every selected unit is theirs. Choosing an unmarked player applies one `units.set-player` with the
selected units in selection order; choosing the marked one applies nothing. The selection stays.

#### Scenario: [player.menu#give] Handing over two units
- **GIVEN** a game with units `U` and `V` of "Player 1", both selected, `U` first
- **WHEN** "Player 2" is chosen in "Player", and the submenu is opened again
- **THEN** "Player 1" was marked at first, one `units.set-player` with `unitIds` [`U`, `V`] and
  `player` 2 is applied, both are still selected, and "Player 2" is now marked
- **AND** choosing "Player 2" again applies no command

#### Scenario: [player.menu#mixed] Units of both players
- **GIVEN** a game with a unit of "Player 1" and one of "Player 2", both selected
- **WHEN** "Player" is opened in the "Edit" menu
- **THEN** neither player is marked

#### Scenario: [player.menu#disabled] Nothing to hand over
- **GIVEN** a new Generic game
- **WHEN** the "Edit" menu is opened with nothing selected; then with its stand selected with Alt; then
  with its unit selected and the Ruler tool on
- **THEN** "Player" is disabled each time

### Requirement: [player.limits] How many players a game can have
A Generic game SHALL have 1 to 8 players and a Triumph! game exactly 2, as the pack says (`pack.data`).
Only the "Players" dialog keeps to these limits: a game with another number of players still loads and
plays.

#### Scenario: [player.limits#triumph] A Triumph! game with three players
- **GIVEN** the JSON of a new Triumph! game with three players in `players`
- **WHEN** it is decoded as a game state
- **THEN** it decodes successfully, with those three players

### Requirement: [player.dialog] The "Players" dialog
"Players…" in the "Game" menu SHALL open a dialog titled "Players" with a row per player, in order: Name,
Colour (`player.dialog-colour`), in Triumph! Faction (`faction.field`), the number of units the player
has, as "No units", "1 unit" or "<n> units", and "Remove". Below are "Add player", "Save" and "Cancel".
"Add player" and "Remove" are absent when the pack's fewest and most players are the same.

#### Scenario: [player.dialog#generic] A new Generic game
- **GIVEN** a new Generic game
- **WHEN** "Players…" is chosen in the "Game" menu
- **THEN** the dialog has two rows, "Player 1" with Colour "Red" and "1 unit", and "Player 2" with
  Colour "Blue" and "No units", each with "Remove" and without Faction, and it has "Add player"

#### Scenario: [player.dialog#triumph] A new Triumph! game
- **GIVEN** a new Triumph! game
- **WHEN** "Players…" is chosen in the "Game" menu
- **THEN** the dialog has two rows, each with Name, Colour, Faction and "No units", and has no "Remove"
  and no "Add player"

### Requirement: [player.dialog-add] Adding and removing players
"Add player" SHALL add a last row with the lowest free seat, the first free colour of `player.colours`
and the name "Player N", with N the smallest whole number from its seat up that gives a name no row
has. It is disabled at the pack's most players. "Remove" removes its row. It is disabled when the
player has units or the dialog is at the pack's fewest players.

#### Scenario: [player.dialog-add#third] A third player
- **GIVEN** the "Players" dialog open on a new Generic game
- **WHEN** "Add player" is clicked
- **THEN** a third row reads "Player 3", "Green" and "No units"

#### Scenario: [player.dialog-add#refill] Free seats, names and colours are used again
- **GIVEN** the "Players" dialog open on a Generic game with the default players and no units
- **WHEN** the first row is removed, "Add player" is clicked and "Save" is clicked
- **THEN** one `players.set` is applied with "Player 2" in seat 2, blue, and then "Player 1" in seat 1,
  red

#### Scenario: [player.dialog-add#limits] At the limits
- **GIVEN** the "Players" dialog open on a new Generic game, whose unit is of "Player 1"
- **WHEN** "Player 2" is removed, and then "Add player" is clicked 7 times
- **THEN** at first "Remove" is disabled for "Player 1" and enabled for "Player 2"; with one row left
  its "Remove" is disabled; and with eight rows "Add player" is disabled

### Requirement: [player.dialog-colour] Choosing a colour
A row's Colour SHALL list the eight colours of `player.colours` by name, in order, each with a swatch.
Choosing a colour that another row has gives that row this row's old colour, so no two rows ever share
one.

#### Scenario: [player.dialog-colour#swap] Swapping colours
- **GIVEN** the "Players" dialog open on a new Generic game
- **WHEN** "Player 1" is given "Blue"
- **THEN** "Player 1" reads "Blue" and "Player 2" reads "Red"

### Requirement: [player.dialog-names] Invalid names
Names SHALL be trimmed before use. A name empty or over 40 characters shows "Enter a name of 1 to 40
characters.", and a name that an earlier row has shows "Another player has this name.". While a message
shows, "Save" is disabled.

#### Scenario: [player.dialog-names#invalid] Blank and repeated names
- **GIVEN** the "Players" dialog open on a new Generic game
- **WHEN** the second Name is set to "  ", then "Player 1 ", then "Ann"
- **THEN** "Enter a name of 1 to 40 characters." shows, then "Another player has this name.", both on
  the second row with "Save" disabled, and then no message, with "Save" enabled

### Requirement: [player.dialog-save] Saving the players
"Save" SHALL close the dialog and apply one `players.set` with the rows in order, or no command when
nothing changed. "Cancel" or Escape closes it and applies none.

#### Scenario: [player.dialog-save#save] One undo step
- **GIVEN** the "Players" dialog open on a new Generic game
- **WHEN** the first Name is set to " Ann ", "Add player" is clicked and "Save" is clicked
- **THEN** exactly one `players.set` is applied, and the players are "Ann", "Player 2" and "Player 3"
- **AND** one undo gives back "Player 1" and "Player 2"

#### Scenario: [player.dialog-save#nothing] Nothing to save
- **GIVEN** the "Players" dialog open on a new Generic game
- **WHEN** "Save" is clicked; and, after reopening it and setting the first Name to "Ann", "Cancel" is
  clicked; and, after doing that again, Escape is pressed
- **THEN** the dialog closes each time, no command is applied, and the first player is "Player 1"
