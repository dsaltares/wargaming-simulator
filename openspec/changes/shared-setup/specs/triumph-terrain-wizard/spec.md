# Spec Delta

## MODIFIED Requirements

### Requirement: [card.draw] Drawing a card
Drawing a card SHALL roll two D6 without a target, drawn as `dice.draw` says: in the "Terrain card" dialog with one `dice.roll`,
and in the "Set up battle" wizard with `prep.roll`. With the first die showing a and the second b, the card is number
6 × (a - 1) + b, not turned.

#### Scenario: [card.draw#number] From dice to a card
- **WHEN** cards are drawn with the dice 1 and 1, 2 and 5, and 6 and 6
- **THEN** they are cards 1, 11 and 36, and three rolls are added to the dice log

### Requirement: [tgen.open] The "Set up battle" wizard
The "Set up battle" wizard SHALL be the "Battle setup" panel (`prep.panel`). "Set up battle…" starts it, with one `setup.set`, at
the step "Topography". The steps are "Topography", "Tactical advantage", "Terrain score", "Pieces" and "Card", in that order.
"Next" goes to the next step once the current one is complete, and is disabled until then. "Back" is offered only on "Card",
and returns to "Pieces" with the card kept. "End setup" ends the wizard with a `setup.finish` `{}`.

#### Scenario: [tgen.open#cancel] Cancelling after a roll
- **GIVEN** a new Triumph! game with the wizard at "Tactical advantage"
- **WHEN** "End setup" is clicked and "Set up battle…" is chosen again
- **THEN** no terrain was added, no deployment was started, the dice log still has the topography roll,
  and the wizard is at "Topography" with its starting values

### Requirement: [tgen.topography] Rolling for topography
"Roll" SHALL roll two D6 (`prep.roll`), the first the far player's and the second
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

### Requirement: [tgen.pick] "Pick for me"
"Pick for me" on the step "Pieces" SHALL fill in the whole step at random, by the app's random source
(`dice.draw`), with choices the step allows and that complete it. Every legal value of "Large pieces"
and of an enabled "Stream" or "Coast" checkbox can come up, and so can every type the topography allows. It
can be used again and changed by hand after. It applies one `setup.set`.

#### Scenario: [tgen.pick#legal] Always a legal set
- **GIVEN** each topography with each score from 2 to 12
- **WHEN** "Pick for me" is used 200 times on each
- **THEN** every result obeys `tgen.types`, `tgen.water` and `tgen.pieces` and enables "Next"
- **AND** over all the results of a topography, each of its types came up at least once

### Requirement: [tgen.card] The step "Card"
The step "Card" SHALL offer "Draw a card" (`card.draw`), and then show the card (`card.art`) with the
pieces laid out on it (`tgen.layout`), each as its outline in its category's colour with its number;
"Turn the card", for the player with the advantage to choose their base edge; and "Lay out again". A
card is drawn once: "Draw a card" is then gone. The card becomes the current card of `card.dialog` on every table
of the game.

#### Scenario: [tgen.card#turn] Drawing, turning and laying out again
- **GIVEN** the wizard at "Card" with 3 pieces and no stream or coast
- **WHEN** "Draw a card" is clicked with the dice showing 1 and 1, then "Turn the card", then "Lay out
  again"
- **THEN** pieces 1, 2 and 3 are first in the boxes NW, NE and S of card 1, and then, both times, in
  SE, SW and N
- **AND** the commands applied were one `setup.roll` and three `setup.set`, one for each layout

### Requirement: [tgen.place] Placing the terrain
"Place terrain" on the step "Card" SHALL apply one `setup.finish` with the `battle` of `tgen.deploy` and the layout shown: the
numbered pieces in order, then the stream or coast, all with new IDs. It turns terrain mode off and selects nothing. It is
disabled until a card is drawn. When the game has terrain, the step reads "This replaces the terrain on the table."

#### Scenario: [tgen.place#one-step] One step of the history
- **GIVEN** a Triumph! game with one `pond`, and the wizard at "Card" with 3 pieces and a coast laid out
- **WHEN** "Place terrain" is clicked
- **THEN** the step showed "This replaces the terrain on the table.", exactly one `setup.finish` is
  applied, and the terrain is the three pieces and the coast, just where the card showed them
- **AND** terrain mode is off, and one undo brings back only the pond, with the wizard at "Card"

### Requirement: [tgen.deploy] Placing the terrain starts the deployment
The `battle` that "Place terrain" sets SHALL have, as `advantage`, the player with the tactical
advantage; as `flankMarches`, the players who may make a flank march (`tgen.advantage`); empty
`lateCamps`; the step `first-camp`; and, as `armies`, the setup's.

#### Scenario: [tgen.deploy#start] From the wizard to the first camp
- **GIVEN** the wizard at "Card" with a card drawn, after a step "Tactical advantage" with maneuver ratings
  of 1 for the far player and 2 for the near one and the dice 1 and 4
- **WHEN** "Place terrain" is clicked
- **THEN** the game's `battle` has `advantage` `b`, `flankMarches` `["a"]`, `lateCamps` `[]`, the step `first-camp`, and the
  setup's `armies`
- **AND** the "Deployment" card reads "Step 1 of 6" and "Player 1: camp"
- **AND** one undo brings back the terrain from before and the wizard at "Card", and removes the card
## REMOVED Requirements

### Requirement: [tgen.save-factions] The chosen factions are saved
**Reason**: A faction chosen in the setup is now saved at once, so that both players see it.
**Migration**: `prep.faction` says when a faction is saved.
