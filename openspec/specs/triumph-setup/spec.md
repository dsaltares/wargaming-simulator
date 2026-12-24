# triumph-setup Specification

## Purpose

Deploying two Triumph! armies in the rulebook's order: who places what and when, the card that guides
the players through it, and where the units they add go.

## Requirements

### Requirement: [battle.edges] Each player's table edge
In a Triumph! game the game's first player SHALL be the far player, whose table edge is the north one,
and the second the near player, whose edge is the south one. A player's zone is the strip 8 MU (160 mm)
deep along their edge, across the table's full width. Facing the enemy is 1800 for the far player and
0 for the near one. The centre third is the middle third of the table's width.

#### Scenario: [battle.edges#order] The order decides, not the seat
- **GIVEN** a new Triumph! game whose players were set to seat 2, "Ann", and then seat 1, "Bo"
- **WHEN** the "Set up battle" wizard is opened
- **THEN** it names "Ann (far edge)" and "Bo (near edge)"

### Requirement: [battle.state] The deployment's progress in the game state
A game state's optional `battle` field, after `players` and before `game`, SHALL be exactly
`{ advantage, flankMarches, lateCamps, step }`. `advantage` is `a` (the far player) or `b` (the near
one). `flankMarches` and `lateCamps` are each `[]`, `["a"]`, `["b"]` or `["a","b"]`. `step` is a step
that `battle.steps` gives for these values, or `done`. Anything else fails to decode with
`invalid-shape` at the offending path.

#### Scenario: [battle.state#json] A deployment as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"battle":{"advantage":"b","flankMarches":["a"],"lateCamps":[],"step":"first-camp"},"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [battle.state#invalid] Invalid values
- **WHEN** that text is decoded with `"advantage":1`, with `"flankMarches":["b","a"]`, with
  `"lateCamps":["a","a"]` and with `"step":"lunch"` instead
- **THEN** each fails with the error code `invalid-shape`, at a path that starts with
  `battle.advantage`, `battle.flankMarches`, `battle.lateCamps` and `battle.step`

#### Scenario: [battle.state#step] A step the order doesn't have
- **WHEN** that text is decoded with `"step":"late-first-camp"`, and, separately, with
  `"lateCamps":["a"]` and its step left as `first-camp`
- **THEN** both fail with the error code `invalid-shape` and the path `battle.step`

### Requirement: [battle.command] The command that sets the progress
The `battle.set` command `{ battle }`, with `battle` as in `battle.state`, SHALL replace the game's
`battle`, or add it, and change nothing else. It always succeeds. Other args fail to decode with
`invalid-shape` at the offending path.

#### Scenario: [battle.command#json] The command as JSON
- **WHEN** `{"type":"battle.set","args":{"battle":{"advantage":"a","flankMarches":[],"lateCamps":["b"],"step":"second-camp"}}}`
  is decoded as a command and encoded again; and `{"type":"battle.set","args":{}}` is decoded
- **THEN** the first decodes successfully and encodes back to exactly the same text, and the second
  fails with the error code `invalid-shape` and the path `args.battle`

#### Scenario: [battle.command#undo] Setting and undoing
- **GIVEN** a new Triumph! game
- **WHEN** `battle.set` is applied with the step `first-camp`, then with the step `second-camp`, both
  with `advantage` `a` and empty lists, and then two undos are done
- **THEN** the step is `first-camp` after the first undo, and the state has no `battle` field after the
  second

### Requirement: [battle.steps] The deployment order
The steps SHALL be, in order: `first-camp`, the disadvantaged player's camp; `second-camp`, the
advantaged player's camp; `centre`, the disadvantaged player's centre troops; `army`, all the advantaged
player's troops; `rest`, the disadvantaged player's remaining troops; and `first-turn`. For a player in
`lateCamps`, their camp step is left out and comes after `rest` instead, as `late-first-camp` or
`late-second-camp`, the disadvantaged player's before the other's. There are always six.

#### Scenario: [battle.steps#order] The order for each choice of late camps
- **WHEN** the steps are listed for `advantage` `b` with `lateCamps` `[]`, `["a"]`, `["b"]` and
  `["a","b"]`
- **THEN** they are `first-camp`, `second-camp`, `centre`, `army`, `rest`, `first-turn`; then
  `second-camp`, `centre`, `army`, `rest`, `late-first-camp`, `first-turn`; then `first-camp`, `centre`,
  `army`, `rest`, `late-second-camp`, `first-turn`; and then `centre`, `army`, `rest`,
  `late-first-camp`, `late-second-camp`, `first-turn`

### Requirement: [battle.card] The "Deployment" card
While a Triumph! game on a 960 × 640 mm table has two players or more and a `battle` whose step isn't
`done`, a card named "Deployment" SHALL show at the top left of the 3D view, at most 320 px wide. It
reads "Step <n> of 6", a heading and a text (`battle.text`), and has the buttons of `battle.advance` and
`battle.add`. It follows the game state, however that changed. Open panels cover it, and the 3D view
keeps its size.

#### Scenario: [battle.card#follows] Shown, undone and reloaded
- **GIVEN** the production app with a new Triumph! game
- **WHEN** `battle.set` with `advantage` `b`, empty lists and the step `centre` is applied, and the page
  is reloaded
- **THEN** there was no "Deployment" card at first, and it reads "Step 3 of 6" and "Player 1: centre
  troops" before and after the reload
- **AND** after one undo there is no card

#### Scenario: [battle.card#done] Nothing to show
- **WHEN** these Triumph! games are shown: one whose `battle` has the step `done`, one without a `battle`,
  and one at the step `centre` whose table is 1200 × 640 mm
- **THEN** none shows a "Deployment" card

### Requirement: [battle.text] What each step says
The card SHALL show the heading and text of its step as the scenario gives them, naming the player whose
step it is and that player's edge as "far" or "near". Nothing is checked: the card says the same whatever
is on the table.

#### Scenario: [battle.text#steps] Every step's words
- **GIVEN** a Triumph! game with the far player "Ann" and the near player "Bo", `advantage` `b`, and no
  flank marches
- **WHEN** the card is read at each step
- **THEN** it reads, as heading and then text:
  - `first-camp`: "Ann: camp", "Place your camp in open terrain, touching the far edge and wholly in the
    centre third of the table."
  - `second-camp`: "Bo: camp", the same text with "near"
  - `centre`: "Ann: centre troops", "Place at least 24 points of troops in the centre third of the table,
    within 8 MU of the far edge: battle line troops first, then other troops, then Skirmishers, and
    allies last. Don't add a stand that garrisons your camp."
  - `army`: "Bo: all troops", "Place all your troops within 8 MU of the near edge, at least 24 points of
    them in the centre third of the table: battle line troops first, then other troops, then Skirmishers,
    and allies last. Don't add a stand that garrisons your camp."
  - `rest`: "Ann: remaining troops", "Place the rest of your troops within 8 MU of the far edge. Don't
    add a stand that garrisons your camp."
  - `late-first-camp`, with `lateCamps` `["a"]`: "Ann: camp", "Place your camp in open terrain, touching
    the far edge anywhere along it."
  - `late-second-camp`, with `lateCamps` `["b"]`: "Bo: camp", the same text with "near"
  - `first-turn`: "Bo: first turn", "Both armies are deployed. Bo takes the first turn."

### Requirement: [battle.flank] What the card says about flank marches
At `centre`, `army` and `rest`, when the player whose step it is is in `flankMarches`, the card SHALL
also read "You may hold back up to 16 points of troops for a flank march, but none of your centre troops.
Don't add them yet." At `first-turn` it also reads "<name> may place a flank march in their first turn."
for each player in `flankMarches`, the advantaged one first.

#### Scenario: [battle.flank#one] One player may
- **GIVEN** the game of `battle.text#steps` with `flankMarches` `["a"]`
- **WHEN** the card is read at each step
- **THEN** the sentence about holding back shows at `centre` and `rest` and at no other step
- **AND** at `first-turn` it reads "Ann may place a flank march in their first turn." and says nothing of
  a flank march by Bo

#### Scenario: [battle.flank#both] Both players may
- **GIVEN** the game of `battle.text#steps` with `flankMarches` `["a","b"]`
- **WHEN** the card is read at `army` and at `first-turn`
- **THEN** at `army` the sentence about holding back shows, and at `first-turn` the sentence for Bo comes
  before the one for Ann

### Requirement: [battle.advance] Going to the next step
The card's "Done" SHALL apply one `battle.set` with the next step of `battle.steps` and all else the
same. It is always enabled. The card's "End setup" applies one with the step `done`. At `first-turn`
there is only "Finish", which does what "End setup" does. None of them changes the selection, the camera
or anything on the table.

#### Scenario: [battle.advance#through] From the first camp to the end
- **GIVEN** a Triumph! game without units at the step `first-camp`, with `advantage` `b`
- **WHEN** "Done" is clicked five times, and then "Finish"
- **THEN** the card reads "Step 1 of 6" at first, and then "Step 2 of 6" to "Step 6 of 6" after each
  click, and is gone after "Finish"
- **AND** exactly six `battle.set` commands were applied, the last with the step `done` and `advantage`
  `b`
- **AND** one undo shows the card at "Step 6 of 6" again

#### Scenario: [battle.advance#end] Ending early
- **GIVEN** a Triumph! game at the step `second-camp`
- **WHEN** "End setup" is clicked
- **THEN** one `battle.set` with the step `done` is applied, and the card is gone

### Requirement: [battle.late-camp] Placing a pack train later
At `first-camp` and `second-camp` the card SHALL have the button "Pack train: place it later". It applies
one `battle.set` that adds the player to `lateCamps` and goes to the step after this one. No other step
has it.

#### Scenario: [battle.late-camp#first] The disadvantaged player's pack train
- **GIVEN** a Triumph! game at the step `first-camp`, with `advantage` `b` and empty lists
- **WHEN** "Pack train: place it later" is clicked, and "Done" is then clicked four times
- **THEN** after the first click `lateCamps` is `["a"]` and the card reads "Step 1 of 6" and "Player 2:
  camp"
- **AND** at the end it reads "Step 5 of 6", "Player 1: camp" and "Place your camp in open terrain,
  touching the far edge anywhere along it.", without "Pack train: place it later"

### Requirement: [battle.add] Adding units from the card
At a camp step the card SHALL have the button "Add camp…", and at `centre`, `army` and `rest` "Add
troops…". Each opens the "Add unit" dialog with Player at the player whose step it is; "Add camp…" also
sets Troop type to the kind of camp their list has (`army.camp-kind`). Every field can still be changed. The step stays the same after "Add".

#### Scenario: [battle.add#buttons] A camp and then troops
- **GIVEN** a Triumph! game at the step `first-camp`, with `advantage` `a`
- **WHEN** "Add camp…" is clicked and then "Add"; and, at the step `army`, "Add troops…" is clicked
- **THEN** the dialog opens with Player "Player 2" and Troop type "Camp", and the camp added belongs to
  "Player 2" while the card still reads "Step 1 of 6"
- **AND** the second time it opens with Player "Player 1" and Troop type "Archers"

#### Scenario: [battle.add#listed] The camp of an imported list
- **GIVEN** a Triumph! game at the step `first-camp`, with `advantage` `b`, whose "Player 1" has a list with
  the card `FC`
- **WHEN** "Add camp…" is clicked
- **THEN** the dialog opens with Player "Player 1" and Troop type "Fortified Camp"

### Requirement: [battle.place-troops] Where troops go during deployment
While the "Deployment" card shows, troops added with "Add unit" SHALL form the row of `troop.add-place`,
turned to face their player's enemy, so that the first is leftmost as that player sees it. The row's
centre is the whole-mm point nearest the camera's focus at which every stand is in their player's zone
(`battle.edges`). This holds for the player chosen in the dialog, whosever step it is.

#### Scenario: [battle.place-troops#far] Four Spear at the far edge
- **GIVEN** a Triumph! game without units at the step `centre`, with the camera's focus at (0, 0)
- **WHEN** 4 stands of "Spear" are added for "Player 1", and then 4 for "Player 2"
- **THEN** the first four are at (60, 168), (20, 168), (-20, 168) and (-60, 168), in that order, facing
  1800, and the others at (-60, -168), (-20, -168), (20, -168) and (60, -168), facing 0

#### Scenario: [battle.place-troops#corner] A focus off to the side
- **GIVEN** a Triumph! game without units at the step `centre`, with the camera's focus at (470, 300)
- **WHEN** 2 stands of "Knights" are added for "Player 1"
- **THEN** they are at (460, 300) and (420, 300), in that order, facing 1800

#### Scenario: [battle.place-troops#over] After the deployment
- **GIVEN** a Triumph! game without units whose `battle` has the step `done`, with the camera's focus at
  (0, 0)
- **WHEN** 1 stand of "Spear" is added for "Player 1"
- **THEN** it is at (0, 0) facing 0

### Requirement: [battle.place-camp] Where a camp goes during deployment
While the "Deployment" card shows, a camp added with "Add unit" SHALL face its player's enemy and touch
its player's edge with its back. Its centre's x is the whole mm nearest the camera's focus at which the
camp is wholly in the centre third, or, for a player in `lateCamps`, on the table. Terrain isn't looked
at.

#### Scenario: [battle.place-camp#third] In the centre third
- **GIVEN** a Triumph! game without units at the step `first-camp`, with the camera's focus at (400, 0)
- **WHEN** a "Camp" with Width 4.0 and Depth 2.0 is added for "Player 1", and one for "Player 2"
- **THEN** they are at (120, 300) facing 1800 and at (120, -300) facing 0

#### Scenario: [battle.place-camp#late] A pack train anywhere along the edge
- **GIVEN** a Triumph! game without units at the step `late-first-camp`, with `advantage` `b`,
  `lateCamps` `["a"]` and the camera's focus at (400, 0)
- **WHEN** a "Pack Trains (camels)" with Width 4.0 and Depth 2.0 is added for "Player 1"
- **THEN** it is at (400, 300) facing 1800

### Requirement: [battle.place-aside] When the place is taken
When a row of `battle.place-troops` or a camp of `battle.place-camp` would overlap a stand of the game, it
SHALL move by the first free offset, in the order of `state.placement`, that still keeps every rule there:
troops in the zone, a camp touching the edge and within its part of it. If there is none, it moves by the
first free offset anywhere on the table. If there is none of those either, no command is applied and the
message "No free space on the table for this unit." is shown.

#### Scenario: [battle.place-aside#zone] Still in the zone
- **GIVEN** a Triumph! game at the step `centre`, with the camera's focus at (0, 0) and one "Spear" of
  "Player 1" at (0, 168) facing 1800
- **WHEN** 1 stand of "Spear" is added for "Player 1"
- **THEN** it is at (0, 183) facing 1800

#### Scenario: [battle.place-aside#camp] Still on the edge
- **GIVEN** a Triumph! game at the step `first-camp`, with the camera's focus at (0, 0) and an 80 × 40 mm
  camp of "Player 1" at (0, 300) facing 1800
- **WHEN** a "Camp" with Width 4.0 and Depth 2.0 is added for "Player 1"
- **THEN** it is at (-80, 300) facing 1800

#### Scenario: [battle.place-aside#full] A full centre third
- **GIVEN** a Triumph! game at the step `first-camp`, with the camera's focus at (0, 0) and a 320 × 40 mm
  camp of "Player 1" at (0, 300) facing 1800
- **WHEN** a "Camp" with Width 4.0 and Depth 2.0 is added for "Player 1"
- **THEN** it is at (0, 260) facing 1800
