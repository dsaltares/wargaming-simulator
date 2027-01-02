# Spec Delta

## Purpose

Setting up a Triumph! battle as a part of the game that everyone at the table follows: its state and commands, the "Battle
setup" panel, and whose step it is. The steps themselves are in `triumph-terrain-wizard`; the deployment is in `triumph-setup`.

## ADDED Requirements

### Requirement: [prep.state] The setup in the game state
A game state's optional `setup` field, after `players` and before `battle`, SHALL be exactly, in order, `{ step, armies,
topography, advantage, score?, pieces?, card? }`, as `prep.fields` says. `step` is `topography`, `advantage`, `score`, `pieces`
or `card`. A state never has both `setup` and `battle`. Anything else fails to decode with `invalid-shape` at the offending
path, for both fields at `setup`.

#### Scenario: [prep.state#json] A setup as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"setup":{"step":"topography","armies":{"a":{"invasion":3,"maneuver":1,"topographies":["steppe"]},"b":{"invasion":1,"maneuver":2,"topographies":["arable","hilly"]}},"topography":{"rolls":[[2,4],[3,4]],"battlefield":"hilly"},"advantage":{"rolls":[]}},"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [prep.state#both] A setup and a deployment
- **WHEN** that text with `"battle":{"advantage":"b","flankMarches":[],"lateCamps":[],"step":"first-camp"},` added before
  `"game"` is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `setup`

### Requirement: [prep.fields] What the setup holds
`armies` SHALL have, for `a` (far) and `b` (near), `{ invasion?, maneuver?, topographies? }`, a field being absent until it is
answered. `topography` is `{ rolls, battlefield? }` and `advantage` `{ rolls }`, a roll being the far and the near player's
face. `battlefield` is there once chosen from several. `score` is `{ roll, chosen? }`, `pieces` `{ kinds, large, water }` with
`null` for no kind and no water, and `card` `{ number, turned, layout }`, `layout` being pieces without IDs or `null`.

#### Scenario: [prep.fields#card] A setup at its last step
- **WHEN** the setup of `prep.state#json` with the step `card`, `"advantage":{"rolls":[[5,2]]}`, and after it
  `"score":{"roll":[1,2],"chosen":2},"pieces":{"kinds":["steep-hill"],"large":0,"water":null},"card":{"number":1,"turned":false,"layout":[{"kind":"steep-hill","position":{"x":-440,"y":160},"facing":900,"size":{"type":"area","outline":"half-oval","width":120,"depth":80,"height":30}}]}`
  is decoded in its game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [prep.fields#invalid] Invalid values
- **WHEN** that text is decoded with the army `a`'s `"invasion":5`, its `"topographies":[]`, the topography roll `[0,4]`, the
  score's `"chosen":13`, the kind `"volcano"` and the card's `"number":37` instead
- **THEN** each fails with `invalid-shape`, at a path that starts with `setup.armies.a.invasion`, `setup.armies.a.topographies`,
  `setup.topography.rolls.0`, `setup.score.chosen`, `setup.pieces.kinds.0` and `setup.card.number`

### Requirement: [prep.steps] A step has what it needs
Decoding SHALL fail with `invalid-shape` at `setup.step` when the step is after `topography` and an army has an unanswered
field or the last topography roll is missing or a tie; after `advantage` and its last roll is missing or a tie; or `pieces` or
`card` and there is no `score` or no `pieces`.

#### Scenario: [prep.steps#missing] Steps reached too early
- **WHEN** the text of `prep.state#json` is decoded with the step `advantage` and the topography rolls `[[2,4]]`, which tie at 5;
  with the step `score`; and the text of `prep.fields#card` without its `score`
- **THEN** each fails with the error code `invalid-shape` and the path `setup.step`

### Requirement: [prep.commands] The setup's commands
The setup's commands SHALL be `setup.set` `{ setup }`, with `setup` as in `prep.state`; `setup.roll` `{ faces, seed }`, with two
faces 1–6 and `seed` as in `dice.commands`; and `setup.finish` `{ battle, terrain }`, with `battle` as in `battle.state` and
`terrain` as the pieces of `terrain.set`, or `{}`. Other args fail to decode with `invalid-shape` at the offending path.

#### Scenario: [prep.commands#json] The commands as JSON
- **WHEN** `{"type":"setup.set","args":{"setup":{"step":"topography","armies":{"a":{},"b":{}},"topography":{"rolls":[]},"advantage":{"rolls":[]}}}}`,
  `{"type":"setup.roll","args":{"faces":[2,4],"seed":7}}`, `{"type":"setup.finish","args":{}}` and
  `{"type":"setup.finish","args":{"battle":{"advantage":"b","flankMarches":[],"lateCamps":[],"step":"first-camp"},"terrain":[]}}`
  are decoded as commands and encoded again
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [prep.commands#invalid] Invalid args
- **WHEN** the second is decoded with the faces `[2]`, and the last without its `battle`
- **THEN** both fail with the error code `invalid-shape`, at `args.faces` and `args.battle`

### Requirement: [prep.set] Setting the setup
Applying `setup.set` SHALL replace the game's `setup`, or add it, take away its `battle`, and change nothing else. It always
succeeds.

#### Scenario: [prep.set#undo] Setting and undoing
- **GIVEN** a Triumph! game whose `battle` is at the step `army`
- **WHEN** `setup.set` is applied with a setup at `topography`, and one undo is done
- **THEN** the state has that `setup` and no `battle` after the command, and the earlier `battle` and no `setup` after the undo

### Requirement: [prep.roll] Rolling in the setup
Applying `setup.roll` SHALL add a roll of two D6 with those faces and no target to the dice log, which tumbles as `dice.tumble`
says for a `dice.roll`, and in the same step of the history record the faces in the setup: at `topography` and `advantage` as
their next roll, at `score` as its `roll`, and at `card` as the card of `card.draw`, not turned and with the layout `null`.

#### Scenario: [prep.roll#topography] One step for the dice and the setup
- **GIVEN** a Triumph! game without rolls, whose setup is that of `prep.state#json` without topography rolls or battlefield
- **WHEN** `setup.roll` is applied with the faces 2 and 4, and one undo is done
- **THEN** after the command the log has one roll of D6s showing 2 and 4, and the setup's topography rolls are `[[2,4]]`
- **AND** after the undo both are empty

#### Scenario: [prep.roll#card] Drawing a card
- **GIVEN** a setup at `card` without a `card`
- **WHEN** `setup.roll` is applied with the faces 2 and 5
- **THEN** `card` is `{ number: 11, turned: false, layout: null }`

### Requirement: [prep.no-roll] When the setup has nothing to roll
`setup.roll` SHALL fail with `no-setup-roll`, changing nothing, when the game has no setup; at `topography` while an army has an
unanswered field; at `topography` or `advantage` after a roll that wasn't a tie; at `score` and `card` after their roll; and at
`pieces`.

#### Scenario: [prep.no-roll#cases] Each case
- **WHEN** `setup.roll` is applied to a new Triumph! game; and to games whose setup is at `topography` with the army `b` `{}`, at
  `topography` after the rolls of `prep.state#json`, at `score` with a `roll`, at `pieces`, and at `card` with a card
- **THEN** it returns `no-setup-roll` each time, and no state changes

### Requirement: [prep.finish] Ending the setup
Applying `setup.finish` SHALL take away the game's `setup` and, when they are given, set its `battle` and replace its terrain with
`terrain`. It fails, changing nothing, with `no-setup` when the game has none, and otherwise as `terrain.set` does.

#### Scenario: [prep.finish#both] With and without terrain
- **GIVEN** a Triumph! game with one `pond` and a setup at `card`
- **WHEN** `setup.finish` is applied with a `battle` at `first-camp` and two pieces; and to the same game, with `{}`
- **THEN** the first has those two pieces, that `battle` and no `setup`, and the second the pond, no `battle` and no `setup`
- **AND** one undo brings back the pond and the setup in each

#### Scenario: [prep.finish#errors] Commands that fail
- **WHEN** `setup.finish` with `{}` is applied to a new Triumph! game, and with two pieces of the same ID to one with a setup
- **THEN** they return `no-setup` and `duplicate-id`, and the games are unchanged

### Requirement: [prep.panel] The "Battle setup" panel
While a Triumph! game on a 960 × 640 mm table has two players and a `setup`, a panel named "Battle setup" SHALL show where the
"Deployment" card does (`battle.card`), at most 320 px wide, scrolling when it is taller than the 3D view. It shows the steps of
`tgen.open` and the current one, and follows the game state, however that changed. It is no dialog: the table can be used
beside it, and it never takes the focus.

#### Scenario: [prep.panel#both] Both players see it
- **GIVEN** `Ana` and `Bo` at the table of their new Triumph! game, both armies answered
- **WHEN** `Ana` clicks "Roll" and the dice show 3 and 1, and `Bo` drags a token meanwhile
- **THEN** within 1 second both panels show the two dice and both scores, and the dice tumble on both tables
- **AND** `Bo`'s drag goes on

#### Scenario: [prep.panel#reload] Reloaded and undone
- **GIVEN** the production app at `/play` with a Triumph! game whose setup is at "Terrain score"
- **WHEN** the page is reloaded, and "Undo" is then clicked once
- **THEN** the panel is at "Terrain score" after the reload, and at "Tactical advantage" after the undo

#### Scenario: [prep.panel#hidden] Nothing to show
- **WHEN** a Triumph! game without a setup, and one with a setup on a 1200 × 640 mm table, are shown
- **THEN** neither shows the panel

### Requirement: [prep.summary] What was decided so far
Above the current step the panel SHALL show a line for each step that is done: "Battlefield: <topography>, <name>'s homeland",
"Tactical advantage: <name>, by <advantage score>", and "Terrain score: <score> (<summary>)", the summary as `tgen.score` words it.

#### Scenario: [prep.summary#lines] At "Pieces"
- **GIVEN** players "Ana" and "Bo" and a setup at `pieces` with the armies and topography rolls of `prep.state#json`, the
  advantage roll 5 and 2, and the score roll 2 and 3 without a chosen score
- **WHEN** the panel is read
- **THEN** it has the lines "Battlefield: Hilly, Bo's homeland", "Tactical advantage: Ana, by 2" and "Terrain score: 5 (3 terrain
  pieces, no coast)"

### Requirement: [prep.faction] A faction starts the fields
Before the setup's first roll, a `players.set` that changes the faction of the far or the near player SHALL also start that
player's army in the setup anew: each field that the list has one entry for is answered with it, and the others are
unanswered; without a faction, both ratings are 0 and the home is unanswered. Choosing a Faction at the step "Topography"
applies one such `players.set` at once, all else about the players unchanged.

#### Scenario: [prep.faction#saved] Saved at once
- **GIVEN** a new Triumph! game at `/play` with the panel at "Topography"
- **WHEN** the far player's Faction is set to "Early Sumerian (3000–2800 BC)"
- **THEN** exactly one `players.set` is applied, "Player 1" has the faction `1a`, and the setup's army `a` is
  `{ invasion: 2, maneuver: 2, topographies: ["delta"] }`
- **AND** one undo takes back both

#### Scenario: [prep.faction#players-dialog] Changed in the "Players" dialog
- **GIVEN** that game before the undo, and the near player's home set to "Dry"
- **WHEN** the far player's Faction is set to "Alexandrian Macedonian (335–319 BC)" in the "Players" dialog, and saved
- **THEN** the panel shows their Maneuver rating "2" and "Arable", their Invasion rating reads "Choose…", and "Roll" is disabled
- **AND** the near player's home is still "Dry"

#### Scenario: [prep.faction#rolled] After the first roll
- **GIVEN** a game whose setup is that of `prep.state#json`
- **WHEN** a `players.set` that gives the far player the faction `1a` is applied
- **THEN** the setup is unchanged

### Requirement: [prep.import] Importing a list in the setup
The step "Topography" SHALL have "Import list…" after each player's Faction, disabled after the first roll, with "List: <list
name>" under it when the player has a list. "Import" (`army.import-dialog`) at once sets the player's faction to the list's, if
it is another (`prep.faction`), and then applies one `army.import`.

#### Scenario: [prep.import#applied] Imported at once
- **GIVEN** a new Triumph! game at `/play` with the panel at "Topography"
- **WHEN** the sample list of `triumph-armies` is imported for "Player 1 (far edge)"
- **THEN** one `players.set` and then one `army.import` for seat 1 are applied, "Player 1" has the faction `1b` and 12 stands in
  reserve, the fields show "2", "2" and "Delta", and it reads "List: Kish at dawn"

### Requirement: [prep.restart] Setting up again
When the game has a `battle`, or a setup with a roll, "Set up battle…" SHALL first ask "Start the setup again from the first roll?
This is for both players.", with "Start again" and "Cancel". "Start again" applies one `setup.set` at the step "Topography" that
keeps the ratings and homes chosen before. In a setup without a roll, "Set up battle…" only shows the panel if it was hidden.

#### Scenario: [prep.restart#deployment] During the deployment
- **GIVEN** a Triumph! game at the step `centre`, with terrain and units, set up with the faction `73c` and its invasion rating
  "2 (In Macedonia under Antipater 334-319 BC)" for the far player
- **WHEN** "Set up battle…" is chosen and "Start again" is clicked
- **THEN** the panel is at "Topography" with that rating still chosen and "Roll" enabled, there is no "Deployment" card, and the
  terrain and units are as they were
- **AND** one undo brings back the card at `centre`

#### Scenario: [prep.restart#cancel] Changing one's mind
- **WHEN** "Set up battle…" is chosen in that game and "Cancel" is clicked
- **THEN** no command is applied

### Requirement: [prep.preview] The terrain before it is placed
While the setup is at `card` and its card has a layout, every table of the game SHALL draw the layout's pieces at their places,
half-transparent, in place of the game's own terrain. They take no pointer input, and aren't terrain of the game. They are named
`terrain-preview`.

#### Scenario: [prep.preview#turn] Turned and placed
- **GIVEN** a Triumph! game with one `pond` and a setup at "Card" with 3 pieces and card 1 drawn
- **WHEN** "Turn the card" and then "Place terrain" are clicked
- **THEN** `terrain-preview` had three pieces where the setup's layout had them before and after the turn, and the pond wasn't
  drawn
- **AND** after "Place terrain" there is no `terrain-preview`, and the three pieces are drawn there as the game's terrain

### Requirement: [prep.hide] Hiding the panel
The "Battle setup" panel and the "Deployment" card SHALL each have "Hide", which folds it, on that screen only, into a button at
the same place. The button shows it again. It reads "Setup", or at a shared table "Setup: your turn" or "Setup: <name>'s turn"
when the step is one player's (`prep.turn`). It stays folded until it is clicked or the page is reloaded, whatever happens.

#### Scenario: [prep.hide#turns] Folded while the turn changes
- **GIVEN** `Ana` and `Bo` at the step "Pieces", which is `Ana`'s, and `Bo` has clicked "Hide"
- **WHEN** `Ana` goes on to the deployment, whose first step is `Bo`'s
- **THEN** `Bo`'s table read "Setup: Ana's turn" and then "Setup: your turn", without the card opening
- **AND** `Ana`'s own card was never folded

#### Scenario: [prep.hide#solo] At `/play`
- **WHEN** "Hide" is clicked on the panel at `/play`, and then "Setup"
- **THEN** the panel is gone, and then back at the same step

### Requirement: [prep.turn] Whose step it is
In a game that had a room, each step SHALL belong to a player: the fields of an army to its own; choosing among several
battlefields to the invaded player; "Terrain score" after its roll, "Pieces" and "Card" to the player with the advantage; and
a deployment step to the player it names. "Roll" for topography, advantage and score, "Next" after the first two,
`first-turn` and "End setup" are anyone's.

#### Scenario: [prep.turn#steps] Each step's player
- **GIVEN** `Ana`, the far player, and `Bo`, where `Bo` is invaded and has two homes, and `Ana` has the advantage
- **WHEN** the setup and then the deployment go from the first step to the last
- **THEN** the steps are: "Topography" before its roll anyone's, and after it `Bo`'s until a battlefield is chosen; "Tactical
  advantage" anyone's; "Terrain score" anyone's before its roll and `Ana`'s after; "Pieces" and "Card" `Ana`'s; `first-camp`
  `Bo`'s, `second-camp` `Ana`'s, `centre` `Bo`'s, `army` `Ana`'s, `rest` `Bo`'s, and `first-turn` anyone's

### Requirement: [prep.act] Acting for the other player
At a shared table, a step or an army's fields that belong to another player SHALL show what is chosen as text, "Waiting for
<name>." and "Act for <name>", in place of its controls. "Act for <name>" shows the controls, on that screen only, until the
step changes. Where nobody in the game is that player, everyone has the controls. The server accepts a change from either.

#### Scenario: [prep.act#waiting] Watching the other choose
- **GIVEN** `Ana` and `Bo` at "Pieces", which is `Ana`'s, for an Arable battlefield with 3 pieces
- **WHEN** `Ana` sets piece 2 to "Woods"
- **THEN** within 1 second `Bo`'s panel lists "Woods" as piece 2, with "Waiting for Ana." and "Act for Ana", and has no list to
  choose from, no "Pick for me" and no "Next"

#### Scenario: [prep.act#act] Acting
- **GIVEN** that table
- **WHEN** `Bo` clicks "Act for Ana", then "Pick for me" and "Next"
- **THEN** both panels are at "Card", and `Bo`'s again reads "Waiting for Ana."

#### Scenario: [prep.act#deployment] During the deployment
- **GIVEN** `Ana` and `Bo` at the step `first-camp`, which is `Bo`'s
- **WHEN** `Ana` reads the "Deployment" card
- **THEN** it has the step's heading and text, "Waiting for Bo.", "Act for Bo", "End setup" and "Hide", and no "Add camp…", "Pack
  train: place it later" or "Done"

#### Scenario: [prep.act#everyone] Without a player for each step
- **WHEN** the panel is shown at `/play`, and at the table of an online game created before this change
- **THEN** every control of every step is there, and no "Waiting for" or "Act for"

### Requirement: [prep.race] Two changes of the setup at once
At a shared table, a `setup.set` or a roll of the setup SHALL be refused when the setup isn't the one its sender saw. For a
`setup.set` the sender sees "Someone else changed the setup first. Your last change was taken back.", unless the setup already is
as they wanted it. For a roll, and for a `battle.set` refused because of a setup (`battle.command`), they see no message.
Changes outside the setup don't matter.

#### Scenario: [prep.race#rolls] Both roll
- **GIVEN** `Ana` and `Bo` at "Topography" with "Roll" enabled
- **WHEN** both click it before hearing of the other's
- **THEN** the game has one roll, both panels show its dice, and neither sees a message

#### Scenario: [prep.race#next] Both go on
- **GIVEN** both at "Topography", which is done
- **WHEN** both click "Next" before hearing of the other's
- **THEN** the setup is at "Tactical advantage" on both tables, and neither sees a message

#### Scenario: [prep.race#choices] Two different choices
- **GIVEN** `Ana` at "Pieces" for an Arable battlefield with 3 pieces, and `Bo` acting for `Ana`
- **WHEN** `Ana` sets piece 2 to "Woods" and `Bo` sets piece 3 to "Rough", before hearing of the other's, and `Ana`'s arrives first
- **THEN** piece 2 is "Woods" and piece 3 has no type on both tables, and only `Bo` sees the message

#### Scenario: [prep.race#move] A move in between
- **GIVEN** both at "Topography" with "Roll" enabled
- **WHEN** `Bo` moves a token, and `Ana` clicks "Roll" before hearing of it
- **THEN** both the move and the roll stay

#### Scenario: [prep.race#deployment] "Done" and "Start again"
- **GIVEN** `Ana` and `Bo` at the step `second-camp`, which is `Ana`'s
- **WHEN** `Bo` clicks "Start again", and `Ana` clicks "Done" before hearing of it
- **THEN** both tables show the panel at "Topography" and no "Deployment" card, and neither player sees a message
