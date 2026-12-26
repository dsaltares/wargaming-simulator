# triumph-armies Specification

## Purpose

A Triumph! player's army: importing it from an army list, the stands that are off the table and why, and
the panel that moves them between the reserve and the battle.

In the scenarios, *the sample list* is the text of `lib/export/__golden__/list.en.json.txt` in the
`triumph-army-builder` repository at commit `a9bbf38`: "Kish at dawn", an invented army with the key `1b`.

## Requirements

### Requirement: [army.points] What a stand is worth
Each troop type SHALL have a cost of 2, 3 or 4 points. A stand of troops is worth its type's cost, or half
its `troop.halfPoints` when it has them (`troop.listed`). Points are shown without needless decimals, as
"3 points" or "3.5 points", and always in the plural.

#### Scenario: [army.points#costs] Every type's cost
- **WHEN** the costs of the troop types are read
- **THEN** `bow-levy`, `horde` and `rabble` cost 2
- **AND** `artillery`, `bad-horse`, `battle-taxi`, `heavy-foot`, `light-foot`, `light-spear`, `pike`,
  `skirmishers`, `war-wagons`, `warband` and `warriors` cost 3
- **AND** `archers`, `cataphracts`, `chariots`, `elephants`, `elite-cavalry`, `elite-foot`, `horse-bow`,
  `javelin-cavalry`, `knights`, `pavisiers`, `raiders` and `spear` cost 4

#### Scenario: [army.points#half] A cheaper stand
- **WHEN** the worth of the troops `{ type: "knights" }` and `{ type: "knights", halfPoints: 7 }` is shown
- **THEN** they read "4 points" and "3.5 points"

### Requirement: [army.cards] The battle cards
There SHALL be exactly 27 battle cards, in the order of the scenario, each with a code and a name.

#### Scenario: [army.cards#list] The catalogue
- **WHEN** the battle cards are listed
- **THEN** they are `AC` "Armored Camelry", `AM` "Ambush", `CC` "Charging Camelry", `CF` "Camel Protected
  Infantry", `CH` "Chained Together", `CT` "Charge Through", `DC` "Deceptive Deployment", `DD` "Deployment
  Dismounting", `ES` "Elephant Screen", `ET` "Screenable", `FC` "Fortified Camp", `HD` "Hoplite Deep
  Formation", `HL` "Hold the Line", `LC` "Light Camelry", `MD` "Mid-Battle Dismounting", `MI` "Mobile
  Infantry", `NC` "No Camp", `PD` "Prepared Defenses", `PL` "Plaustrella", `PT` "Pack Train and Herds",
  `SB` "Supporting Bowmen", `SC` "Scythed Chariots and Stampedes", `SF` "Sword-Fighting Cavalry", `SP`
  "Supportable", `SS` "Shower Shooting", `SV` "Separated Valets" and `SW` "Standard Wagon"

### Requirement: [army.state] The armies in the game state
A game state's optional `armies` field, after `battle` and before `game`, SHALL be a non-empty list of `{
seat, list?, offTable, lostCamps? }`, in ascending order of `seat`, each a different player's of the game.
`list` is `{ name, cards }`: a name of 1 to 80 characters without spaces at its ends, and different codes of
`army.cards` in their order. An army without a `list` has a stand in `offTable` or a lost camp. Anything else
fails to decode with `invalid-shape` at the offending path.

#### Scenario: [army.state#json] An army as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"armies":[{"seat":1,"list":{"name":"Kish at dawn","cards":["FC","SS"]},"offTable":[{"id":"AAAAAAAAAAAAAAAAAAAAA","place":"reserve","troop":{"type":"chariots","general":true}}]},{"seat":2,"list":{"name":"Late","cards":[]},"offTable":[]}],"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [army.state#invalid] Invalid armies
- **WHEN** that text is decoded with, in turn, the second army's seat 1, its seat 3, the first army's
  `cards` `["SS","FC"]`, its `name` `" Kish"`, and the second army's `list` left out
- **THEN** each fails with the error code `invalid-shape`, at a path that starts with `armies.1.seat`,
  `armies.1.seat`, `armies.0.list.cards`, `armies.0.list.name` and `armies.1` in turn

### Requirement: [army.off-table] Stands off the table
Each entry of `offTable` SHALL be `{ id, place, camp?, troop }`. `id` is a stand ID that nothing else in the
game has. `place` is `reserve`, `aside`, `garrison` or `lost`. `camp`, there for a garrison only, is the ID of
a stand on the table that is a camp of the same player's and has no other garrison. `troop` is as in
`troop.state`. Anything else fails to decode with `invalid-shape` at the offending path.

#### Scenario: [army.off-table#garrison] A garrison as JSON
- **GIVEN** a Triumph! game's JSON whose only stand is a camp of "Player 1" with the ID
  `CCCCCCCCCCCCCCCCCCCCC`
- **WHEN** it is decoded with an army of seat 1 whose `offTable` is
  `[{"id":"AAAAAAAAAAAAAAAAAAAAA","place":"garrison","camp":"CCCCCCCCCCCCCCCCCCCCC","troop":{"type":"spear"}}]`,
  and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [army.off-table#invalid] Invalid stands
- **WHEN** that text is decoded with, in turn, the stand's `id` `CCCCCCCCCCCCCCCCCCCCC`, its `place`
  `"lunch"`, its `place` `"reserve"` with `camp` kept, its `camp` `BBBBBBBBBBBBBBBBBBBBB`, and the army's seat 2
- **THEN** each fails with the error code `invalid-shape`, at the paths `armies.0.offTable.0.id`,
  `armies.0.offTable.0.place` and, for the last three, `armies.0.offTable.0.camp`

#### Scenario: [army.off-table#lost] A lost stand as JSON
- **WHEN** the text of `army.state#json` is decoded with the `place` `"lost"` instead of `"reserve"`, and encoded
  again; and it is decoded with that place and `"camp":"CCCCCCCCCCCCCCCCCCCCC"` after it
- **THEN** the first decodes successfully and encodes back to exactly the same text
- **AND** the second fails with the error code `invalid-shape` and the path `armies.0.offTable.0.camp`

### Requirement: [army.commands] The army commands
The army commands SHALL be `army.import` `{ seat, list, stands }`, with `list` as in `army.state` and `stands`
a non-empty list of `{ id, troop }`; `army.place` `{ units }`, a non-empty list shaped as that of
`clip.command`; `army.take-off` `{ unitIds, place }`, with `place` `reserve`, `aside` or `lost`;
`army.set-place` `{ standIds, place, camp? }`, with `camp` for `garrison` only; and `army.discard` `{ standIds
}`. Other args fail to decode with `invalid-shape` at the offending path.

#### Scenario: [army.commands#json] The commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"army.import","args":{"seat":2,"list":{"name":"Kish at dawn","cards":["FC"]},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","troop":{"type":"spear"}}]}}`
  - `{"type":"army.place","args":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spear","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["AAAAAAAAAAAAAAAAAAAAA"]},"stands":[{"id":"AAAAAAAAAAAAAAAAAAAAA","base":{"shape":"rect","width":40,"depth":15},"position":{"x":0,"y":0},"facing":0,"troop":{"type":"spear"}}]}]}}`
  - `{"type":"army.take-off","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"place":"aside"}}`
  - `{"type":"army.set-place","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"],"place":"garrison","camp":"CCCCCCCCCCCCCCCCCCCCC"}}`
  - `{"type":"army.discard","args":{"standIds":["AAAAAAAAAAAAAAAAAAAAA"]}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [army.commands#invalid] Invalid args
- **WHEN** the third text is decoded with `"place":"garrison"`, and the fourth without its `camp`
- **THEN** each fails with the error code `invalid-shape`, at the paths `args.place` and `args.camp`

#### Scenario: [army.commands#lost] Taking off as lost
- **WHEN** `{"type":"army.take-off","args":{"unitIds":["U1nitXq8_Pw3rTz-k7Ld5"],"place":"lost"}}` is decoded as a
  command and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

### Requirement: [army.import] Importing an army
Applying `army.import` SHALL remove every unit of the player in `seat`, their camps included, and replace
their army with one that has `args.list` and, all in reserve, `args.stands` in that order. The other player's
units and army, and all else, stay the same. It fails, changing nothing, with `player-not-found` when no
player has the seat, and `duplicate-id` when an ID is repeated or is another's that stays in the game.

#### Scenario: [army.import#replace] Replacing an army
- **GIVEN** a Triumph! game in which "Player 1" has two units of "Spear" and a camp on the table and one
  stand in reserve, and "Player 2" has one unit of "Knights"
- **WHEN** `army.import` is applied for seat 1 with the list "Kish at dawn" and three new stands
- **THEN** the only unit in the game is "Player 2"'s, and "Player 1"'s army is "Kish at dawn" with exactly
  those three stands, in reserve
- **AND** one undo brings back the two units, the camp and the earlier stand in reserve

#### Scenario: [army.import#errors] Imports that fail
- **GIVEN** a new Triumph! game to which a unit of "Player 2" with the stand `S` was added
- **WHEN** `army.import` is applied for seat 3; for seat 1 with a stand whose ID is `S`; and for seat 1 with
  the same ID twice
- **THEN** they return `player-not-found`, `duplicate-id` and `duplicate-id`, and the game is unchanged

### Requirement: [army.place] Placing stands from the reserve
Applying `army.place` SHALL add each entry of `units` as `unit.add` does and take its stands out of the
reserve of the unit's player, all in one step of the history. The stands get the troop and base that the
args give. It fails, changing nothing, with `not-in-reserve` when a stand isn't in that player's reserve, and
otherwise with the error that `unit.add` gives.

#### Scenario: [army.place#one] From the reserve to the table
- **GIVEN** a Triumph! game whose "Player 1" has the stands `A` and `B` of `spear` in reserve
- **WHEN** `army.place` is applied with a one-stand unit of "Player 1" that holds `A` at (0, 0)
- **THEN** `A` is on the table and only `B` is in reserve
- **AND** one undo puts `A` back in reserve, before `B`

#### Scenario: [army.place#errors] Placements that fail
- **GIVEN** that game before the command, with a stand of "Player 2" at (0, 0) and `B` set aside
- **WHEN** `army.place` is applied with `A` at (300, 0) in a unit of "Player 2"; with `B` at (300, 0) in a
  unit of "Player 1"; and with `A` at (0, 0) in a unit of "Player 1"
- **THEN** they return `not-in-reserve`, `not-in-reserve` and `stand-overlap`, and the game is unchanged

### Requirement: [army.take-off] Taking units off the table
Applying `army.take-off` SHALL remove the listed units and add each of their stands that has a `troop` to the
end of its player's `offTable`, with its ID, its troop and `args.place`, in the order of the args. A player
without an army gets one without a `list`. Stands without a `troop` are only removed, except camps that are
lost (`army.lose-camp`). It fails, changing nothing, with `unit-not-found` or `invalid-unit-list` as
`units.remove` does.

#### Scenario: [army.take-off#both] A stand and a camp
- **GIVEN** a Triumph! game without armies, in which "Player 2" has a unit with the stand `A` of the troop
  `{ type: "knights", general: true }`, and a camp
- **WHEN** `army.take-off` with the place `reserve` is applied to both units
- **THEN** no unit is left, and the armies are exactly one, of seat 2, without a `list` and with only `A` in
  reserve, still the general

#### Scenario: [army.take-off#last] An empty army goes
- **GIVEN** the game of `army.take-off#both` after the command
- **WHEN** `A` is placed again with `army.place`
- **THEN** the state has no `armies` field

#### Scenario: [army.take-off#lost] Lost stands of both players
- **GIVEN** a Triumph! game in which "Player 1" has a list, a unit with the stand `A` of `spear` on the table and
  the stand `B` in reserve, and "Player 2" has no army and a unit with the stand `C` of `knights`
- **WHEN** `army.take-off` with the place `lost` is applied to the units of `C` and `A`
- **THEN** no unit is left, "Player 1" has `B` in reserve and then `A` lost, and "Player 2" has an army without a
  `list` and with only `C`, lost
- **AND** one undo brings back both units, and "Player 2" has no army

### Requirement: [army.set-place] Moving stands that are off the table
Applying `army.set-place` SHALL give the listed off-table stands `args.place`, and a garrison `args.camp`, in
the same order. A garrison puts one `garrisoned` token on its camp's unit; leaving takes it away. It fails,
changing nothing, with `stand-not-found` for a stand that isn't off the table;
`invalid-stand-list` for none, a repeated one, or several for a garrison; `camp-not-found` when the
stand's player has no such camp; and `camp-garrisoned` when another stand garrisons it.

#### Scenario: [army.set-place#garrison] Into the camp and out again
- **GIVEN** a Triumph! game whose "Player 1" has a camp `C` and the stands `A` and `B` in reserve
- **WHEN** `army.set-place` makes `A` the garrison of `C`, and then puts `A` in reserve
- **THEN** after the first `A` garrisons `C`, whose unit has the tokens `[{"kind":"garrisoned","count":1}]`
- **AND** after the second `A` and `B` are in reserve, in that order, and the unit has no `tokens` field

#### Scenario: [army.set-place#errors] Moves that fail
- **GIVEN** a Triumph! game whose "Player 1" has a camp `C` garrisoned by `A`, and `B` in reserve, and whose
  "Player 2" has a camp `D`
- **WHEN** `army.set-place` is applied to an unknown stand with `aside`; to `B` twice with `aside`; to `B`
  with the garrison of `D`; and to `B` with the garrison of `C`
- **THEN** they return `stand-not-found`, `invalid-stand-list`, `camp-not-found` and `camp-garrisoned`, and the
  game is unchanged

### Requirement: [army.garrison-follow] A garrison without its camp
When a command removes a camp from the table or gives it to another player, its garrison SHALL go back to its
player's reserve in the same step of the history, unless the camp is lost (`army.lose-camp`). A camp given to
another player loses its `garrisoned` token.

#### Scenario: [army.garrison-follow#removed] The camp is deleted
- **GIVEN** a Triumph! game whose "Player 1" has a camp garrisoned by `A`
- **WHEN** the camp's unit is removed with `units.remove`
- **THEN** `A` is in the reserve of "Player 1", and one undo brings back the camp, its token and `A` as its
  garrison

#### Scenario: [army.garrison-follow#given] The camp changes hands
- **GIVEN** a Triumph! game whose "Player 1" has a camp garrisoned by `A`
- **WHEN** the camp's unit is given to seat 2 with `units.set-player`
- **THEN** `A` is in the reserve of "Player 1", and the camp's unit has no `tokens` field

### Requirement: [army.discard] Dropping stands from an army
Applying `army.discard` SHALL remove the listed off-table stands and lost camps from the game. A garrison
takes its camp's `garrisoned` token with it. It fails, changing nothing, with `stand-not-found` for an ID that
is neither's and `invalid-stand-list` for an empty list or a repeated ID.

#### Scenario: [army.discard#one] One of two
- **GIVEN** a Triumph! game whose "Player 1" has the stands `A` and `B` in reserve
- **WHEN** `army.discard` is applied to `A`, and then to `A` again
- **THEN** only `B` is left after the first, and the second returns `stand-not-found`

#### Scenario: [army.discard#camp] A camp that wasn't sacked
- **GIVEN** a Triumph! game whose "Player 1" has no list, no stands off the table and one lost camp `C`
- **WHEN** `army.discard` is applied to `C`
- **THEN** the state has no `armies` field, and one undo brings back the lost camp

### Requirement: [army.general] The general may be off the table
A player's off-table generals SHALL count as their generals in `troop.one-general`, `troop.transfer-general`
and `troop.paste-general`. Placing the general or taking them off the table keeps them the general.

#### Scenario: [army.general#replaced] A new general while the old one is in reserve
- **GIVEN** a Triumph! game whose "Player 1" has the general `A` in reserve and the stand `B` of `spear` on
  the table
- **WHEN** `stand.set-general` with `true` is applied to `B`
- **THEN** `B` is the general and `A` is an ordinary stand in reserve, and one undo reverses both

### Requirement: [army.players] A player with an army stays
`players.set` SHALL also fail with `player-has-units`, changing nothing, when an army's seat isn't in the new
list.

#### Scenario: [army.players#reserve] Only a reserve
- **GIVEN** a Triumph! game without units whose "Player 2" has one stand in reserve
- **WHEN** `players.set` is applied with only `{ seat: 1, name: "Ann", colour: "red" }`
- **THEN** it returns the error code `player-has-units` and the game is unchanged

### Requirement: [army.read] Reading a list
A list SHALL be read from the JSON that Triumph! Army Builder copies: `format` `triumph-army-builder`,
`version` 1, `game` `triumph`, and the rest in `list`. Unknown fields are ignored. The faction is the army list
whose ID is `key`. The army's name is `listName`, trimmed and cut to 80 characters, or `armyName` when that is
empty. Its cards are the known codes in `battleCards` and `camp`.

#### Scenario: [army.read#sample] The sample list
- **WHEN** the sample list is read
- **THEN** the faction is `1b`, the name "Kish at dawn" and the cards `DD`, `FC`, `SF` and `SS`, in that order
- **AND** a field `"extra": 1` added at any level changes nothing

### Requirement: [army.read-stands] The stands of a list
A list's stands SHALL be those of `contingents[].options[].lines[]`, in order, `stands` of them for each line.
Codes map to troop types as the scenario says. The first stand of the first line whose `general` is true is
the general. A stand's `battleLine` is its option's, unless `none`; its `ally` is `true` when its contingent's
`kind` is `allied`; and its `note` is its option's `description`, trimmed and cut to 120 characters, unless
empty.

#### Scenario: [army.read-stands#sample] The sample list's stands
- **WHEN** the sample list is read
- **THEN** it has 12 stands, whose troops are, in order:
  - one `{ type: "chariots", general: true, halfPoints: 10, battleLine: "all", note: "Chariots with 2 crew" }`
    and two of the same without `general`
  - `{ type: "light-foot", note: "Hill and marsh dwellers" }` and
    `{ type: "rabble", note: "Hill and marsh dwellers" }`
  - two `{ type: "raiders", note: "Seasonal raiders" }`
  - three `{ type: "knights", halfPoints: 7, battleLine: "half", note: "Noble knights" }`
  - two `{ type: "horde", battleLine: "all" }`

#### Scenario: [army.read-stands#ally] An allied contingent
- **WHEN** the sample list is read with the `kind` of its second contingent changed to `allied`
- **THEN** the two `horde` stands also have `ally: true`, and no other stand does

#### Scenario: [army.read-stands#codes] Every code
- **WHEN** each troop type code of the builder is read
- **THEN** `ARC` is `archers`, `ART` `artillery`, `BAD` `bad-horse`, `BLV` `bow-levy`, `BTX` `battle-taxi`,
  `CAT` `cataphracts`, `CHT` `chariots`, `ECV` `elite-cavalry`, `EFT` `elite-foot`, `ELE` `elephants`, `HBW`
  `horse-bow`, `HFT` `heavy-foot`, `HRD` `horde`, `JCV` `javelin-cavalry`, `KNT` `knights`, `LFT`
  `light-foot`, `LSP` `light-spear`, `PAV` `pavisiers`, `PIK` `pike`, `RBL` `rabble`, `RDR` `raiders`, `SKM`
  `skirmishers`, `SPR` `spear`, `WBD` `warband`, `WRR` `warriors` and `WWG` `war-wagons`

### Requirement: [army.read-points] Cards that change what a stand is worth
The cards `AC` and `CC` SHALL make a stand worth 3 points, `SF` 3.5 and `PL` 4; then `SS` adds 1. A card
applies to every stand of the options whose `description` is in its `attachedTo`, if those stands are as many as
its `stands`. Otherwise it changes nothing, and the import dialog says so (`army.import-dialog`). Other cards
change nothing.

#### Scenario: [army.read-points#sample] The sample list's points
- **WHEN** the sample list is read
- **THEN** its Chariots are worth 5 points each, its Knights 3.5, and the 12 stands 42.5 points together

#### Scenario: [army.read-points#unmatched] A card for some of the stands
- **WHEN** the sample list is read with the `stands` of its `SS` card changed to 2
- **THEN** its Chariots have no `halfPoints`, and `SS` is reported as not matched

### Requirement: [army.import-dialog] The "Import list" dialog
"Import list…" SHALL open a dialog titled "Import list", naming the player, with 'In Triumph! Army Builder choose "Copy as text…", then "JSON", and paste it here.', an empty field
"Army list", "Import" and "Cancel". For a valid list it shows "<list name>: <n> stands, <points>" and the
faction's label, and, for each card not matched, '"<card name>" isn't counted in the points: its stands aren't
clear.' Only then is "Import" enabled. It, "Cancel" and Escape close only this dialog.

#### Scenario: [army.import-dialog#valid] Pasting the sample list
- **GIVEN** the "Import list" dialog open for "Player 1" of a new Triumph! game
- **WHEN** the sample list is pasted
- **THEN** "Import" was disabled at first, and is enabled after
- **AND** the dialog shows "Kish at dawn: 12 stands, 42.5 points" and "Gilgamesh Era Sumerian (2799–2334 BC)"

#### Scenario: [army.import-dialog#unmatched] A card that isn't counted
- **GIVEN** the "Import list" dialog open
- **WHEN** the list of `army.read-points#unmatched` is pasted
- **THEN** it shows "Kish at dawn: 12 stands, 39.5 points" and '"Shower Shooting" isn't counted in the
  points: its stands aren't clear.', and "Import" is enabled

### Requirement: [army.import-errors] Lists that can't be imported
While the field isn't empty and holds no valid list, the "Import list" dialog SHALL show one message, the first
of the scenario that applies, and "Import" is disabled. A list isn't valid when a troop type is unknown, or a
line's `stands` isn't a whole number from 1 to 100.

#### Scenario: [army.import-errors#messages] Each message
- **GIVEN** the "Import list" dialog open
- **WHEN** the field is given, in turn: "Kish"; `{"format":"other"}`; the sample list with `"version": 2`; the
  builder's sample Fantasy Triumph! list (`fantasy-list.en.json.txt`); the sample list with the key `999z`; with
  the troop type `CHT` changed to `XXX`; with 0 stands of Light Foot; and with no contingents
- **THEN** it shows "This isn't a list from Triumph! Army Builder." for the first two; "This list is from a
  newer Triumph! Army Builder than this app knows."; "Only Triumph! lists can be imported, not Fantasy
  Triumph!."; 'There is no faction for "Fixture Builder Army".'; "This list can't be read." for the next two;
  and "This list has no troops."
- **AND** when the field is emptied no message shows, and "Import" is disabled

### Requirement: [army.import-replaces] What an import replaces
When the player has stands on or off the table, the "Import list" dialog SHALL also show "This replaces
<player>'s army: <n> stands, <m> of them on the table." with n all their stands, camps included, and m those on
the table. For one stand it reads "1 stand".

#### Scenario: [army.import-replaces#warning] Part of an army deployed
- **GIVEN** a Triumph! game whose first player, "Ann", has 11 stands in reserve, 3 troop stands on the table
  and a camp, and whose second, "Bo", has a single stand, on the table
- **WHEN** "Import list…" is opened for each in the "Players" dialog
- **THEN** it shows "This replaces Ann's army: 15 stands, 4 of them on the table." and "This replaces Bo's
  army: 1 stand, 1 of them on the table."

### Requirement: [army.players-dialog] Importing in the "Players" dialog
In a Triumph! game each row of the "Players" dialog SHALL have "Import list…" after Faction. "Import" sets the
row's Faction to the list's and shows "List: <list name>" under it, until another Faction is chosen, which
forgets the import. "Save" then also applies one `army.import` for each row with an import, in order, after the
`players.set` of `player.dialog-save`. "Cancel" imports nothing. A row whose player already has a list shows its
name too.

#### Scenario: [army.players-dialog#save] Imported on "Save"
- **GIVEN** the "Players" dialog open on a new Triumph! game
- **WHEN** the sample list is imported in the first row and "Save" is clicked
- **THEN** the row read "Gilgamesh Era Sumerian (2799–2334 BC)" and "List: Kish at dawn" before "Save"
- **AND** one `players.set` and then one `army.import` are applied, "Player 1" has the faction `1b` and 12
  stands in reserve, all with new IDs, and one undo leaves the faction and takes away the army

#### Scenario: [army.players-dialog#forget] Imports that are forgotten
- **GIVEN** the "Players" dialog open on a new Triumph! game, with the sample list imported in the first row
- **WHEN** its Faction is set to "Early Sumerian (3000–2800 BC)" and "Save" is clicked; and, in another new
  Triumph! game, the same import is followed by "Cancel"
- **THEN** the first applies only a `players.set`, with the faction `1a`, and the second no command

### Requirement: [army.wizard] Importing in the "Set up battle" wizard
The step "Topography" SHALL have "Import list…" after each player's Faction, disabled after the first roll. It
works as in `army.players-dialog`, and the faction fills in the fields (`tgen.faction`). The first "Roll"
applies one `army.import` for each player with an import, the far player's first, after the `players.set` of
`tgen.save-factions` and before the `dice.roll`. Cancelling before that roll imports nothing.

#### Scenario: [army.wizard#roll] From the list to the first roll
- **GIVEN** the wizard just opened on a new Triumph! game
- **WHEN** the sample list is imported for "Player 1 (far edge)", "Dry" is chosen for "Player 2 (near edge)" and
  "Roll" is clicked
- **THEN** Player 1's fields showed "2", "2" and "Delta" before the roll
- **AND** the commands applied are one `players.set`, one `army.import` for seat 1 and one `dice.roll`, in that
  order

#### Scenario: [army.wizard#cancel] Cancelled before the roll
- **GIVEN** the wizard open on a new Triumph! game, with the sample list imported for Player 1
- **WHEN** "Cancel" is clicked
- **THEN** no command is applied

### Requirement: [army.panel] The "Armies" panel
In a Triumph! game "Armies…" in the "Game" menu SHALL open a panel named "Armies", 320 px wide, where the
Tokens panel goes (`token.panel`). Opening either closes the other. In a window narrower than 960 px, the
Armies and Dice panels close each other as in `token.panel-narrow`. "Close Armies" closes it; presses on the 3D
view and Escape don't. It is closed when the app loads and when a Generic game is shown.

#### Scenario: [army.panel#swap] One place for two panels
- **GIVEN** a Triumph! game in a window 1280 × 800 px, with the Dice panel open
- **WHEN** "Armies…" is chosen in the "Game" menu, and then "Tokens" is clicked
- **THEN** after the first the Armies panel is 320 px wide and its right edge touches the Dice panel's left edge
- **AND** after the second the Tokens panel is open there, the Armies panel is closed and the Dice panel is
  still open

#### Scenario: [army.panel#narrow] A narrow window
- **GIVEN** a Triumph! game in a window 800 × 800 px with the Armies panel open
- **WHEN** "Dice" is clicked, and then "Armies…" is chosen
- **THEN** only the Dice panel is open after the first, and only the Armies panel after the second

### Requirement: [army.panel-army] What the panel says of each army
For each player, in order, the panel SHALL show their name; their list's name and "Battle cards: " with the
cards' names joined by ", ", if any; "On the table: <n> stands, <points>", of their troops there;
`army.lost-section`; and then "Reserve: <n> stands, <points>", "Set aside: …" and "Garrison: …", each above
its rows. The last two are absent when empty. One is "1 stand". A player with no army and no troops on the
table has 'No army. Import a list in "Players…".' instead of all but the name.

#### Scenario: [army.panel-army#imported] An imported army and none
- **GIVEN** a new Triumph! game in which the sample list was imported for "Player 1"
- **WHEN** the Armies panel is opened, and then the general is placed
- **THEN** under "Player 1" it reads "Kish at dawn", "Battle cards: Deployment Dismounting, Fortified Camp,
  Sword-Fighting Cavalry, Shower Shooting", "On the table: 0 stands, 0 points" and "Reserve: 12 stands, 42.5
  points", without "Set aside" or "Garrison"
- **AND** under "Player 2" it reads 'No army. Import a list in "Players…".'
- **AND** after the general is placed it reads "On the table: 1 stand, 5 points" and "Reserve: 11 stands, 37.5
  points"

### Requirement: [army.panel-rows] A row for equal stands
Off-table stands of one place whose troops are equal SHALL share a row, in the order of their first stand; each
garrison has its own. A row reads its type's name, with ", general" for the general, and its number of stands.
Below stand, joined by " · " and each only when it applies: its note; "Battle line" for `all` or "Half battle
line" for `half`; "Ally"; and its points, as "<points> each".

#### Scenario: [army.panel-rows#sample] The sample list in reserve
- **GIVEN** the game of `army.panel-army#imported` with the Armies panel open and all 12 stands in reserve
- **WHEN** the rows of the reserve are read
- **THEN** they are, in order: "Chariots, general" 1; "Chariots" 2; "Light Foot" 1; "Rabble" 1; "Raiders" 2;
  "Knights" 3; and "Horde" 2
- **AND** below the first it reads "Chariots with 2 crew · Battle line · 5 points each", below "Knights" "Noble
  knights · Half battle line · 3.5 points each", and below "Horde" "Battle line · 2 points each"

### Requirement: [army.choose] Choosing stands in the reserve
Each row of the reserve SHALL have the number of stands chosen, 0 at first, with the buttons "−", "+" and "All".
"−" is disabled at 0, and "+" and "All" when all are chosen. Below the player's rows is "<n> chosen, <points>",
and the buttons "Place", "Place as…", "Set aside", "Garrison camp" and "Remove", all disabled while none is
chosen. A row's first stands are the ones chosen. After any of them the player's numbers are 0 again, and a
number is never more than its row has.

#### Scenario: [army.choose#count] Choosing five stands
- **GIVEN** the panel of `army.panel-rows#sample`
- **WHEN** "All" is clicked for "Chariots, general", "Chariots" and "Raiders", and then "+" and "−" once each for
  "Horde"
- **THEN** it reads "5 chosen, 23 points", and "Place" is enabled
- **AND** when the import is undone and redone, it reads "0 chosen, 0 points" and "Place" is disabled

### Requirement: [army.place-button] "Place"
"Place" SHALL apply one `army.place` with the chosen stands, in the panel's order, each in a skirmish unit of its
own as `troop.add` makes them, named after its type and with its type's base. The new units become the only
selection. The panel stays open, and nothing else changes.

#### Scenario: [army.place-button#row] Placing in the zone
- **GIVEN** the choice of `army.choose#count` at the deployment step `centre` with `advantage` `b`, no units on
  the table and the camera's focus at (0, 0)
- **WHEN** "Place" is clicked
- **THEN** exactly one `army.place` is applied, adding "Chariots", "Chariots 2", "Chariots 3", "Raiders" and
  "Raiders 2" for "Player 1", at (80, 180), (40, 180), (0, 180), (-40, 170) and (-80, 170), all facing 1800
- **AND** "Chariots" holds the general, the stands keep their IDs and troops, the five units are the only
  selection, and 7 stands are left in reserve

### Requirement: [army.place-where] Where placed stands go
Placed stands SHALL form a row, each touching the next, with their fronts in line. The row is as deep as its
deepest stand. Its centre goes where `troop.add-place` puts a row's, or, while the "Deployment" card shows,
where `battle.place-troops` and `battle.place-aside` do. When there is no room, no command is applied, the
message "No free space on the table for this unit." is shown, and the choice stays.

#### Scenario: [army.place-where#flank] After the deployment
- **GIVEN** the choice of `army.choose#count` in a Triumph! game whose `battle` has the step `done`, without
  units on the table, with the camera's focus at (0, 0)
- **WHEN** "Place" is clicked
- **THEN** the Chariots are at (-80, 0), (-40, 0) and (0, 0) and the Raiders at (40, 10) and (80, 10), all facing
  0

#### Scenario: [army.place-where#full] No room
- **GIVEN** a Triumph! game whose only stand on the table has a 960 × 640 mm base at (0, 0), and one "Spear" in
  reserve, chosen
- **WHEN** "Place" is clicked
- **THEN** no command is applied, "No free space on the table for this unit." is shown and "1 chosen, 4 points"
  still reads

### Requirement: [army.place-as] "Place as…"
"Place as…" SHALL open a list of the pack's troop types by group. Choosing one does what "Place" does, with that
type, its name and its base for every chosen stand. A stand is then worth the greater of what it was worth and
the new type's cost. All else about its troop stays.

#### Scenario: [army.place-as#dismount] Knights on foot
- **GIVEN** the panel of `army.panel-rows#sample`, with one "Knights" and the "Rabble" chosen
- **WHEN** "Heavy Foot" is chosen in "Place as…"
- **THEN** one `army.place` adds "Heavy Foot" and "Heavy Foot 2", with 40 × 15 mm bases, the "Rabble" in the
  first as it is earlier in the panel
- **AND** their troops are `{ type: "heavy-foot", note: "Hill and marsh dwellers" }` and
  `{ type: "heavy-foot", halfPoints: 7, battleLine: "half", note: "Noble knights" }`

### Requirement: [army.aside-button] "Set aside" and "Remove"
"Set aside" SHALL apply one `army.set-place` with the chosen stands and `aside`, and "Remove" one `army.discard`
with them. Each row under "Set aside" and "Garrison" has "Back to reserve", which applies one `army.set-place`
with `reserve` to its first stand. Under a set aside row of "Skirmishers", "Archers" or "Bow Levy" it also reads
"Each can support <n> stands.", with n the type's cost.

#### Scenario: [army.aside-button#bowmen] Bowmen set aside and taken back
- **GIVEN** a Triumph! game with the Armies panel open and two equal "Skirmishers" in reserve
- **WHEN** both are chosen and "Set aside" is clicked, and then "Back to reserve" is clicked
- **THEN** after the first the panel reads "Set aside: 2 stands, 6 points" and "Each can support 3 stands."
- **AND** after the second it reads "Set aside: 1 stand, 3 points" and "Reserve: 1 stand, 3 points"

#### Scenario: [army.aside-button#remove] Removing a stand
- **GIVEN** that game before "Set aside"
- **WHEN** one stand is chosen and "Remove" is clicked
- **THEN** one `army.discard` is applied and "Reserve: 1 stand, 3 points" shows

### Requirement: [army.garrison-button] "Garrison camp"
"Garrison camp" SHALL be enabled when exactly one stand is chosen and the player has a camp on the table without
a garrison. It applies one `army.set-place` that makes the stand the garrison of the first such camp in the
game's order. The garrison's row also names its camp's unit, as "in <name>".

#### Scenario: [army.garrison-button#camp] A garrison
- **GIVEN** a Triumph! game with the Armies panel open, in which "Player 1" has one "Spear" and one "Horde" in
  reserve and no camp
- **WHEN** the "Horde" is chosen; then a "Camp" is added for "Player 1"; then "Garrison camp" is clicked; and
  then the "Spear" is chosen
- **THEN** "Garrison camp" is disabled, then enabled, and disabled again at the end
- **AND** the panel reads "Garrison: 1 stand, 2 points" with the row "Horde" "in Camp", and the camp shows a
  "Garrisoned" token

### Requirement: [army.menu] "Take off the table" in the "Edit" menu
In a Triumph! game the "Edit" menu SHALL have the submenu "Take off the table" after "Player", with "Lost",
"Back to reserve" and "Set aside". Each applies one `army.take-off` with the selected units, in selection
order, and `lost`, `reserve` or `aside`. The submenu is enabled when at least one unit is selected, every
selected unit's stand has a `troop` or is a camp, and measure mode is off. With a camp selected only "Lost" is
enabled.

#### Scenario: [army.menu#take-off] Two units
- **GIVEN** a Triumph! game without armies in which "Player 1" has the units "Spear" and "Knights" and a camp
- **WHEN** both units are selected and "Back to reserve" is chosen
- **THEN** exactly one `army.take-off` is applied, nothing is selected and both stands are in reserve
- **AND** when the camp is then selected, "Take off the table" opens with "Lost" enabled, and "Back to reserve"
  and "Set aside" disabled

#### Scenario: [army.menu#lost] Lost without a deployment
- **GIVEN** a Triumph! game without a `battle` or armies, in which "Player 1" has the units "Spear" and "Camp"
- **WHEN** both are selected and "Lost" is chosen
- **THEN** exactly one `army.take-off` with the place `lost` is applied, and nothing is selected
- **AND** "Player 1" has one lost stand and one lost camp

### Requirement: [army.delete] Delete during the deployment
While the "Deployment" card shows, "Delete" and its keys (`delete.selected`) SHALL apply one `army.take-off`
with the selected units and `reserve`, instead of `units.remove`, when one of them has troops and its player's
army has a `list`. When `battle` has the step `done`, `army.delete-lost` says what they do. Otherwise they
work as before.

#### Scenario: [army.delete#reserve] An imported army and one added by hand
- **GIVEN** a Triumph! game at the step `centre`, in which "Player 1" imported the sample list and placed the
  general, and "Player 2" has no army and one unit of "Spear", added with "Add unit"
- **WHEN** the general's unit is selected and Delete is pressed, and then the "Spear" unit is selected and Delete
  is pressed
- **THEN** the first applies one `army.take-off`, and "Player 1" has 12 stands in reserve
- **AND** the second applies one `units.remove`, and "Player 2" has no army

#### Scenario: [army.delete#over] After the deployment
- **GIVEN** that game before Delete, with the step `done` instead
- **WHEN** the general's unit is selected and Delete is pressed
- **THEN** one `army.take-off` with the place `lost` is applied, and "Player 1" has 11 stands in reserve and the
  general lost

### Requirement: [army.card] "Place troops…" on the "Deployment" card
At `centre`, `army` and `rest`, the "Deployment" card SHALL have the button "Place troops…" before "Add troops…"
when the player whose step it is has a stand in reserve. It opens the Armies panel, if it is closed, and scrolls
it to that player.

#### Scenario: [army.card#open] Only with a reserve
- **GIVEN** a Triumph! game in which the sample list was imported for "Player 1", at the step `centre` with
  `advantage` `b`
- **WHEN** "Place troops…" is clicked, and then "Done"
- **THEN** the Armies panel is open and shows the rows of "Player 1"
- **AND** at the step `army`, "Player 2"'s, the card has "Add troops…" and no "Place troops…"

### Requirement: [army.card-camp] What the card says of a list's camp
At a player's camp step the card SHALL also read, for each of these cards their list has, in this order: `NC`,
'Your list has No Camp: click "Done" without placing one.'; `SW`, "Your list has a Standard Wagon: you may place
it with your centre troops instead, as a camp 4 to 6 MU wide and 2 MU deep."; and `PT`, "Your list has Pack
Train and Herds: you may place your camp later.", the last not at a late camp step.

#### Scenario: [army.card-camp#lines] Each card's line
- **GIVEN** Triumph! games at the step `first-camp` with `advantage` `b`, whose "Player 1" has a list with the
  cards `NC`; `PT` and `SW`; and `FC`
- **WHEN** the "Deployment" card is read in each
- **THEN** the first has the line of No Camp, the second those of the Standard Wagon and then of the pack train,
  and the third none of the three
- **AND** in the second, after "Pack train: place it later", the line of the pack train doesn't show at the step
  `late-first-camp`

### Requirement: [army.camp-kind] The camp a list has
The kind of camp of a player's list SHALL be `fortified-camp` when it has the card `FC`, else `pack-donkeys` when
it has `PT`, and else `camp`. A player without a list has `camp`.

#### Scenario: [army.camp-kind#cards] By card
- **WHEN** the kind is read for lists with the cards `FC` and `PT`; `PT`; `SW`; and none
- **THEN** it is `fortified-camp`, `pack-donkeys`, `camp` and `camp`

### Requirement: [army.lost-camps] Lost camps
An army's optional `lostCamps` SHALL be a non-empty list of `{ id, camp }`: `id` a stand ID that nothing else
in the game has, and `camp` the ID of a kind of camp (`camp.kinds`). Anything else fails to decode with
`invalid-shape` at the offending path. A lost camp isn't an off-table stand: `army.set-place` and `army.place`
don't move it.

#### Scenario: [army.lost-camps#json] A lost camp as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"armies":[{"seat":2,"offTable":[],"lostCamps":[{"id":"CCCCCCCCCCCCCCCCCCCCC","camp":"fortified-camp"}]}],"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [army.lost-camps#invalid] Invalid lost camps
- **WHEN** that text is decoded with, in turn, `"lostCamps":[]`, the lost camp's `camp` `"castle"`, and its `id`
  `V1StGXR8_Z5jdHi6B-myT`
- **THEN** each fails with the error code `invalid-shape`, at the paths `armies.0.lostCamps`,
  `armies.0.lostCamps.0.camp` and `armies.0.lostCamps.0.id`

#### Scenario: [army.lost-camps#stays] It can't go in the reserve
- **GIVEN** a Triumph! game whose "Player 1" has the lost camp `C`
- **WHEN** `army.set-place` with the place `reserve` is applied to `C`
- **THEN** it returns `stand-not-found` and the game is unchanged

### Requirement: [army.lose-camp] Losing a camp
Applying `army.take-off` with the place `lost` SHALL also add each camp in the listed units to the end of its
player's `lostCamps`, with its ID and kind, in the order of the args. The camp's garrison gets the place
`lost`, where it is in `offTable`. It is all one step of the history.

#### Scenario: [army.lose-camp#garrison] A sacked camp and its garrison
- **GIVEN** a Triumph! game whose "Player 1" has a `fortified-camp` `C` garrisoned by `A`, and `B` in reserve
- **WHEN** `army.take-off` with the place `lost` is applied to the camp's unit
- **THEN** "Player 1" has the lost camp `{ id: C, camp: "fortified-camp" }`, `A` is lost and has no `camp` field,
  and `B` is in reserve
- **AND** one undo brings back the camp with its `garrisoned` token and `A` as its garrison

#### Scenario: [army.lose-camp#not-lost] A camp taken off otherwise
- **GIVEN** that game before the command
- **WHEN** `army.take-off` with the place `aside` is applied to the camp's unit
- **THEN** the camp is gone, "Player 1" has no `lostCamps`, and `A` and `B` are in reserve

### Requirement: [army.delete-lost] Delete after the deployment
In a Triumph! game whose `battle` has the step `done`, "Delete" and its keys (`delete.selected`) SHALL apply
one `army.take-off` with the selected units and `lost`, instead of `units.remove`, when one of them has troops
or a camp, whether or not its player has a list. "Cut" (`clip.cut`) still applies `units.remove`.

#### Scenario: [army.delete-lost#both] Stands of both players and a camp
- **GIVEN** a Triumph! game without armies whose `battle` has the step `done`, in which "Player 1" has the units
  "Spear" and "Camp", and "Player 2" has the unit "Knights"
- **WHEN** all three are selected and Delete is pressed
- **THEN** exactly one `army.take-off` with the place `lost` is applied, and nothing is selected
- **AND** "Player 1" has one lost stand and one lost camp, and "Player 2" one lost stand

#### Scenario: [army.delete-lost#no-battle] A game without a guided deployment
- **GIVEN** a Triumph! game without a `battle`, whose "Player 1" imported the sample list and placed the general
- **WHEN** the general's unit is selected and Delete is pressed
- **THEN** one `units.remove` is applied, and "Player 1" has 11 stands in reserve and none lost

#### Scenario: [army.delete-lost#cut] Cut isn't a loss
- **GIVEN** the game of `army.delete-lost#both`, with "Spear" selected
- **WHEN** "Cut" is chosen in the "Edit" menu
- **THEN** one `units.remove` is applied and the state has no `armies` field

### Requirement: [army.lost-points] The points a player has lost
A player's lost points SHALL be what each of their stands with the place `lost` is worth (`army.points`), and
8 for each of their lost camps, whatever its kind. Nothing else counts: not stands in reserve, set aside or in
a garrison, and not battle cards.

#### Scenario: [army.lost-points#sum] What counts and what does not
- **GIVEN** a Triumph! game whose "Player 1" has lost a `fortified-camp`, a `spear` and `{ type: "knights",
  halfPoints: 7 }`, and has an `archers` in reserve, a `skirmishers` set aside and a `horde` garrisoning another
  camp
- **WHEN** the lost points are counted
- **THEN** "Player 1" has lost 15.5 points and "Player 2" 0

### Requirement: [army.lost-section] Losses in the "Armies" panel
Between "On the table" and "Reserve" the "Armies" panel SHALL show "Lost: <n> stands, <points> of 16 points",
when a player has lost any, with n their lost stands and camps. Below are the stands' rows
(`army.panel-rows`), each with "Back to reserve" as in `army.aside-button`, and then a row for each lost camp:
its kind's name, 1, "8 points each" and "Remove", which applies one `army.discard` with it.

#### Scenario: [army.lost-section#rows] A lost general, two Horde and a camp
- **GIVEN** a Triumph! game with the Armies panel open, in which "Player 1" imported the sample list and has lost
  the general, two "Horde" and a `fortified-camp`, and "Player 2" has one unit of "Spear" and has lost nothing
- **WHEN** the panel is read
- **THEN** under "Player 1" it reads "Lost: 4 stands, 17 of 16 points" above "Reserve: 9 stands, 33.5 points", with
  the rows "Chariots, general" 1, "Horde" 2 and "Fortified Camp" 1, the last with "8 points each" below it
- **AND** under "Player 2" there is no "Lost"

#### Scenario: [army.lost-section#mistakes] Taking losses back
- **GIVEN** that game
- **WHEN** "Back to reserve" is clicked in the row "Horde", and then "Remove" in the row "Fortified Camp"
- **THEN** one `army.set-place` with `reserve` is applied and then one `army.discard`
- **AND** it reads "Lost: 3 stands, 15 of 16 points" after the first and "Lost: 2 stands, 7 of 16 points" after the
  second, with "Reserve: 10 stands, 35.5 points"

### Requirement: [army.victory] The victory condition
In a game with two players, a player SHALL meet the victory condition while the other has lost at least 16
points and they have lost fewer points than the other (`army.lost-points`). The "Armies" panel then reads,
above the first player, "<player> meets the victory condition: <other> has lost <points>, and <player>
<points>. It counts at the end of a turn." Otherwise there is no such text. Nothing else changes: the game
goes on.

#### Scenario: [army.victory#who] Who meets it
- **WHEN** the victory condition is checked for these points lost by "Ann" and "Bo", in turn: 0 and 15.5; 0 and
  16; 12 and 16; 16 and 16; 20 and 16; and 20 and 20.5
- **THEN** it is met by nobody, Ann, Ann, nobody, Bo and Ann

#### Scenario: [army.victory#panel] Met, and taken back
- **GIVEN** a Triumph! game with the Armies panel open and the `battle` step `done`, in which "Ann" has lost one
  "Spear", and "Bo" has lost three and has a camp garrisoned by a fourth on the table
- **WHEN** Bo's camp is selected and Delete is pressed
- **THEN** there was no text of `army.victory` before, and the panel now reads "Ann meets the victory condition:
  Bo has lost 24 points, and Ann 4 points. It counts at the end of a turn."
- **AND** after one undo the text is gone

### Requirement: [army.lost-import] Importing over losses
Lost stands and lost camps SHALL count in the stands of `army.import-replaces`, as stands that aren't on the
table, and `army.import` takes them away with the rest of the player's army.

#### Scenario: [army.lost-import#fresh] A fresh army
- **GIVEN** a Triumph! game whose first player, "Ann", has 9 stands in reserve, one on the table, two lost and a
  lost camp
- **WHEN** the "Import list" dialog is opened for Ann in the "Players" dialog, the sample list is imported and
  "Save" is clicked
- **THEN** the dialog showed "This replaces Ann's army: 13 stands, 1 of them on the table."
- **AND** Ann's army has the 12 new stands in reserve, none lost and no `lostCamps`
