## ADDED Requirements

### Requirement: [tgen.faction] A faction fills in the fields
Faction on the step "Topography" SHALL work as in `faction.field`, starting at the player's faction. With
one, Invasion rating, Maneuver rating and Home topography each show the list's entry, written as in
`faction.summary`, when it has one. When it has several, the field is a list of them starting at
"Choose…", which must be answered. The chosen ratings and home are used in the later steps. Changing the
faction starts that player's three fields anew.

#### Scenario: [tgen.faction#several] A list with two invasion ratings
- **GIVEN** a Triumph! game whose first player has the faction `73c` and whose second has none
- **WHEN** the wizard is opened and "Dry" is chosen for "Player 2 (near edge)"
- **THEN** Player 1's Maneuver rating shows "2" and Home topography "Arable", neither of them editable,
  and Invasion rating reads "Choose…" and offers "4 (Under Alexander 335-328 BC)" and "2 (In Macedonia
  under Antipater 334-319 BC)"
- **AND** "Roll" is disabled until one of them is chosen

#### Scenario: [tgen.faction#rolls] The chosen entries count
- **GIVEN** the wizard open with the faction `73c` for the far player, its invasion rating "2 (In
  Macedonia under Antipater 334-319 BC)" chosen, and the near player without a faction, with the invasion
  rating 0 and "Dry"
- **WHEN** "Roll" is clicked and the dice show 1 and 4
- **THEN** the scores are 3 and 4 and the battlefield is Arable, without a question

#### Scenario: [tgen.faction#homes] A home with two topographies
- **GIVEN** the wizard open with the faction `44b` for the far player and its home "Dry or Delta (728-662
  BC)" chosen
- **WHEN** the far player's invasion score is the lower one
- **THEN** the battlefield is asked for from "Dry" and "Delta"

#### Scenario: [tgen.faction#change] Another faction
- **GIVEN** the wizard open on a new Triumph! game, with the far player's Invasion rating set to 3
- **WHEN** their Faction is set to "Early Sumerian (3000–2800 BC)", and then to "No faction"
- **THEN** the fields show "2", "2" and "Delta", and then Invasion rating 0, Maneuver rating 0 and no
  topography

### Requirement: [tgen.save-factions] The chosen factions are saved
The first "Roll" of the step "Topography" SHALL first apply one `players.set` with the factions chosen in
the wizard, all else about the players unchanged, or none when no faction changed. Cancelling before that
roll saves nothing.

#### Scenario: [tgen.save-factions#roll] Saved with the roll
- **GIVEN** the wizard open on a new Triumph! game
- **WHEN** the far player's Faction is set to "Early Sumerian (3000–2800 BC)", "Dry" is chosen for the near
  one, and "Roll" is clicked
- **THEN** one `players.set` and then one `dice.roll` are applied, and "Player 1" has the faction `1a`
- **AND** when "Cancel" is clicked instead of "Roll", no command is applied

### Requirement: [tgen.deploy] Placing the terrain starts the deployment
The `battle.set` that "Place terrain" applies SHALL have, as `advantage`, the player with the tactical
advantage; as `flankMarches`, the players who may make a flank march (`tgen.advantage`); empty
`lateCamps`; and the step `first-camp`. It replaces any deployment the game has.

#### Scenario: [tgen.deploy#start] From the wizard to the first camp
- **GIVEN** the wizard at "Card" with a card drawn, after a step "Tactical advantage" with maneuver ratings
  of 1 for the far player and 2 for the near one and the dice 1 and 4
- **WHEN** "Place terrain" is clicked
- **THEN** the commands applied are a `battle.set` with `{ advantage: "b", flankMarches: ["a"],
  lateCamps: [], step: "first-camp" }` and then a `terrain.set`
- **AND** the "Deployment" card reads "Step 1 of 6" and "Player 1: camp"
- **AND** one undo brings back the terrain from before and leaves the card, and a second removes the card

## MODIFIED Requirements

### Requirement: [tgen.open] The "Set up battle" wizard
"Set up battle…" SHALL open a dialog titled "Set up battle" at the step "Topography". The steps
are "Topography", "Tactical advantage", "Terrain score", "Pieces" and "Card", in that order, the
current one marked. "Next" goes to the next step once the current one is complete, and is disabled
until then. "Back" is offered only on "Card", and returns to "Pieces" with the card kept. "Cancel" or
Escape closes the wizard and forgets it; rolls made and factions saved stay.

#### Scenario: [tgen.open#cancel] Cancelling after a roll
- **GIVEN** a new Triumph! game with the wizard at "Tactical advantage"
- **WHEN** "Cancel" is clicked and "Set up battle…" is chosen again
- **THEN** no terrain was added, no deployment was started, the dice log still has the topography roll,
  and the wizard is at "Topography" with its starting values

### Requirement: [tgen.armies] The two armies
The step "Topography" SHALL ask, for "<name> (far edge)" and "<name> (near edge)" (`battle.edges`), a
Faction (`tgen.faction`) and three fields. Without a faction they are an Invasion rating and a Maneuver
rating, each a list of 0 to 4 starting at 0, and a Home topography: one or more of "Arable", "Forest",
"Hilly", "Steppe", "Dry", "Marsh" and "Delta", none chosen at first. "Roll" is disabled until every
field of both is answered. The fields can't be changed after the first roll.

#### Scenario: [tgen.armies#ready] When the roll is allowed
- **GIVEN** the wizard just opened on a new Triumph! game
- **WHEN** "Arable" and "Hilly" are chosen for "Player 1 (far edge)", and then "Dry" for "Player 2
  (near edge)"
- **THEN** "Roll" is disabled until "Dry" is chosen, and enabled after

### Requirement: [tgen.topography] Rolling for topography
"Roll" SHALL apply one `dice.roll` of two D6 without a target, the first the far player's and the second
the near player's. Each player's invasion score is their die plus their invasion rating. When the scores
are equal the step reads "A tie. Roll again." and stays. Otherwise the battlefield has the home
topography of the player with the lower score. If they have several, a list of those asks which, and
must be answered. The step shows both dice and both scores.

#### Scenario: [tgen.topography#lower] The lower score is invaded
- **GIVEN** the far player with invasion rating 3 and "Steppe", and the near player with 1, "Arable" and
  "Hilly"
- **WHEN** the dice show 2 and 4, "Roll" is clicked again, and they show 3 and 4
- **THEN** the first is a tie at 5, the second makes the scores 6 and 5, and the battlefield is asked
  for from "Arable" and "Hilly"
- **AND** "Next" is enabled once "Hilly" is chosen

### Requirement: [tgen.advantage] Rolling for tactical advantage
The step "Tactical advantage" SHALL roll as `tgen.topography` does, with the maneuver ratings. Ties
are rolled again. The player with the higher score has the advantage, and the advantage score is the
difference, or 0 if there was a tie. A player may make a flank march if their die in the step's first
roll was 1 or less than their maneuver rating. The step names the players by their names.

#### Scenario: [tgen.advantage#clear] A clear win
- **GIVEN** maneuver ratings of 3 for Player 1 and 1 for Player 2
- **WHEN** the dice show 2 and 1
- **THEN** the step reads "Player 1 has the tactical advantage, with a score of 3.", "Player 1 may make
  a flank march." and "Player 2 may make a flank march."

#### Scenario: [tgen.advantage#tie] A tie rolled again
- **GIVEN** maneuver ratings of 3 for Player 1 and 1 for Player 2
- **WHEN** the dice show 3 and 5, and, rolled again, 1 and 6
- **THEN** the step reads "Player 2 has the tactical advantage, with a score of 0." and names no flank
  march

### Requirement: [tgen.place] Placing the terrain
"Place terrain" on the step "Card" SHALL apply the `battle.set` of `tgen.deploy`, and then one
`terrain.set` with the layout shown: the numbered pieces in order, then the stream or coast, all with
new IDs. It closes the wizard, turns terrain mode off and selects nothing. It is disabled until a card
is drawn. When the game has terrain, the step reads "This replaces the terrain on the table."

#### Scenario: [tgen.place#one-step] One step of the history
- **GIVEN** a Triumph! game with one `pond`, and the wizard at "Card" with 3 pieces and a coast laid out
- **WHEN** "Place terrain" is clicked
- **THEN** the step showed "This replaces the terrain on the table.", exactly one `terrain.set` is
  applied, and the terrain is the three pieces and the coast, just where the card showed them
- **AND** terrain mode is off, and one undo brings back only the pond

## RENAMED Requirements

- FROM: `### Requirement: [tgen.open] The "Generate terrain" wizard`
- TO: `### Requirement: [tgen.open] The "Set up battle" wizard`
