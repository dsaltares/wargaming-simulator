# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
