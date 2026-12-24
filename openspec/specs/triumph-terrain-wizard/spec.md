# triumph-terrain-wizard Specification

## Purpose

Setting up the terrain of a Triumph! game by its rules: the dice, the pieces a topography allows, the
terrain cards, and laying the pieces out on the table.

## Requirements

### Requirement: [card.deck] The 36 terrain cards
There SHALL be 36 terrain cards, numbered 1 to 36. The table's six terrain boxes, 16 × 16 MU each, are
NW, N and NE along the far edge, and SW, S and SE along the near one. A card gives six numbered
locations, each a box and one or two of its sides (n far, s near, e right, w left); a stream's two
ends, each a box and a side; and the coast's table edge, e or w.

#### Scenario: [card.deck#cards] Every card
- **WHEN** the cards are listed as `number: locations 1 to 6 | stream ends | coast`
- **THEN** they are:
  - 1: NW:w NE:sw S:nw SW:sw SE:s NW:s | NW:n SW:s | e
  - 2: SW:w SE:nw NW:w N:sw NE:n NW:ne | NW:n SW:s | e
  - 3: NW:w SE:sw N:se SW:w NE:n SW:e | NW:n SW:s | e
  - 4: NE:n NW:s S:ne SW:s SE:s NW:e | NW:n SW:w | e
  - 5: SE:s SW:e NW:ne N:se NE:n NW:sw | NW:n SW:w | e
  - 6: NE:n SW:sw S:nw NW:nw SE:s SW:n | NW:n SW:w | e
  - 7: SW:w SE:w N:sw SW:n NE:n NE:s | NW:w SW:s | e
  - 8: NW:n NE:s SW:sw N:sw SE:s NE:nw | NW:w SW:s | e
  - 9: SW:w NE:nw N:se NW:sw SE:s SE:n | NW:w SW:s | e
  - 10: SW:w NE:sw NW:sw S:nw SE:s NE:n | NW:w SW:s | e
  - 11: NW:n SW:sw N:sw SE:s NE:n SW:n | NW:w SW:s | e
  - 12: SW:w NW:n SE:s N:se NE:n SW:e | NW:w SW:s | e
  - 13: SE:s NW:e SW:nw S:ne NE:n NE:s | NW:n SW:s | e
  - 14: NE:n SE:sw N:se SE:n NW:w NW:s | NW:n SW:s | e
  - 15: SE:s NE:n NW:nw N:se SW:w SW:e | NW:n SW:s | e
  - 16: NW:w SE:w NW:s S:nw NE:n NE:s | NW:n SW:w | e
  - 17: SW:s NW:nw N:se SE:s NE:n SW:e | NW:n SW:w | e
  - 18: NW:w SW:se SW:nw N:sw NE:n SE:n | NW:n SW:w | e
  - 19: NE:e SW:ne NE:sw NW:n SE:e SE:sw | NE:n SE:s | w
  - 20: SE:e NE:sw SW:s NW:n NE:e S:nw | NE:n SE:s | w
  - 21: SW:s NW:se SE:n SE:se NW:n SW:e | NE:n SE:s | w
  - 22: SW:s NE:w SE:sw SE:n NE:e NW:se | NE:n SE:e | w
  - 23: NW:n SW:s SE:w NE:nw NE:e S:nw | NE:n SE:e | w
  - 24: SE:s NE:nw NW:se SE:n NE:e SW:s | NE:n SE:e | w
  - 25: SE:e NW:n NW:se SE:w NE:e NE:nw | NE:n SE:s | w
  - 26: NE:n SE:sw NW:n SW:n SW:s S:ne | NE:e SE:s | w
  - 27: NE:n SW:n SE:nw NW:ne SW:s S:nw | NE:e SE:s | w
  - 28: NE:n SW:ne NE:s NW:n SE:e N:se | NE:e SE:s | w
  - 29: NE:n NW:se SW:e NW:n SW:s NE:sw | NE:e SE:s | w
  - 30: SE:e NW:e SW:e NE:n NW:n S:ne | NE:e SE:s | w
  - 31: NW:n NE:w SE:se SW:s NE:e S:nw | NE:n SE:s | w
  - 32: SW:s SE:nw NW:s SE:se NW:n NE:e | NE:n SE:s | w
  - 33: NW:n SE:w SE:se NW:s SW:s N:s | NE:n SE:s | w
  - 34: NE:e NW:n SE:n SW:s SE:s N:sw | NE:n SE:e | w
  - 35: SE:s SW:n NW:e NW:n SW:s NE:s | NE:n SE:e | w
  - 36: NE:e SW:n SE:s NW:ne SW:s S:ne | NE:n SE:e | w

### Requirement: [card.turn] Turning a card
A turned card SHALL be the card rotated by 180°: NW and SE, N and S, and NE and SW change places, as
do n and s, and e and w. Location numbers stay.

#### Scenario: [card.turn#first] Card 1 turned
- **WHEN** card 1 is turned
- **THEN** its locations are SE:e, SW:ne, N:se, NE:ne, NW:n and SE:n, its stream runs from SE:s to
  NE:n, and its coast is w
- **AND** turned again, it is card 1

### Requirement: [card.draw] Drawing a card
Drawing a card SHALL apply one `dice.roll` of two D6 without a target, drawn as `dice.draw` says. With
the first die showing a and the second b, the card is number 6 × (a - 1) + b, not turned.

#### Scenario: [card.draw#number] From dice to a card
- **WHEN** cards are drawn with the dice 1 and 1, 2 and 5, and 6 and 6
- **THEN** they are cards 1, 11 and 36, and three rolls are added to the dice log

### Requirement: [card.art] A card is drawn as our own SVG
A card SHALL be drawn as an inline SVG of the table, far edge up, in the app's theme colours and with
no image file: the six boxes; a numbered marker at each location, a disc, or a half disc on a table
edge for locations 1 and 5; a bar along each side a marker must touch; an arrow marked "Stream" at
each stream end; and a band marked "Coast" along the coast's edge. Under it stands "Card <number>".

#### Scenario: [card.art#first] Card 1's drawing
- **WHEN** card 1 is drawn, and then turned
- **THEN** its six markers are inside the boxes of their locations and touch the sides given there,
  its two arrows are on the stream's sides, its coast band is on the right, and it reads "Card 1"
- **AND** turned, the coast band is on the left and every number is still upright

#### Scenario: [card.art#label] The card in words
- **WHEN** card 1's text alternative is read
- **THEN** it is "Terrain card 1. 1: far left box, left side. 2: far right box, near and left sides. 3:
  near middle box, far and left sides. 4: near left box, near and left sides. 5: near right box, near
  side. 6: far left box, near side. Stream: far left box, far side, to near left box, near side.
  Coast: right edge."

### Requirement: [card.dialog] The "Terrain card" dialog
"Terrain card…" SHALL open a dialog titled "Terrain card" with the current card, or "No card drawn
yet."; "Draw a card" (`card.draw`); "Turn the card" (`card.turn`); the checkbox "Show on the table"
(`card.overlay`); and "Close". Without a card, the last two before "Close" are disabled. The current
card and the checkbox are kept until the page is reloaded or another game is shown.

#### Scenario: [card.dialog#draw] Drawing and turning
- **GIVEN** a new Triumph! game with the "Terrain card" dialog open
- **WHEN** "Draw a card" is clicked and the dice show 1 and 1, "Turn the card" is clicked, and the
  dialog is closed and opened again
- **THEN** it showed "No card drawn yet." at first, then card 1, and now card 1 turned

### Requirement: [card.overlay] A card on the table
While "Show on the table" is checked, the current card SHALL be drawn flat on the table, under the
stands: its boxes' borders, and its markers and their numbers, stream arrows and coast band at the
card's places, a marker being 6 MU across. It takes no pointer input and is no part of the game state.
It is named `terrain-card`.

#### Scenario: [card.overlay#markers] Card 1 on the table
- **GIVEN** a new Triumph! game with card 1 as the current card
- **WHEN** "Show on the table" is checked, and later unchecked
- **THEN** `terrain-card` is drawn with marker 1's flat side on x = -480 centred at y = 160, marker 2
  centred at (220, 60) and marker 3 at (-100, -60), each within 0.5 mm, and is gone after
- **AND** no command is applied by either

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

### Requirement: [tgen.score] The terrain score
The step "Terrain score" SHALL roll two D6 once and add them up. "Change the score" then lists the
results the player with the advantage may choose: every score within the advantage score of the roll,
from 2 to 12, starting at the roll. The step shows the number of pieces and whether a coast is allowed,
from `tgen.table`, for the chosen score.

#### Scenario: [tgen.score#change] Changing the score
- **GIVEN** an arable battlefield and an advantage score of 2
- **WHEN** the dice show 1 and 2, and the score is then changed to 4
- **THEN** the list offers 2, 3, 4 and 5, and starts at 3 with "2 terrain pieces, no coast"
- **AND** at 4 it reads "2 terrain pieces, coast allowed"

### Requirement: [tgen.table] How many pieces a score gives
The number of terrain pieces SHALL depend on the score and the topography as listed below. A coast is
allowed at the scores 4, 7 and 10.

#### Scenario: [tgen.table#counts] Every score
- **WHEN** the number of pieces is read for the scores 2 to 12
- **THEN** it is 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5 for Steppe and Dry; 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6
  for Forest and Marsh; and 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6 for Arable, Hilly and Delta

### Requirement: [tgen.types] The types a topography allows
Each topography SHALL have one compulsory type and some optional ones, given below by the names of
`pack.terrain`. A set of pieces has at least one of the compulsory type, and at most one Stream, one
Oasis, one Village, one Gentle hill if Arable, and one Woods if Steppe.

#### Scenario: [tgen.types#table] Every topography
- **WHEN** the types are listed as compulsory, then optional
- **THEN** they are: Arable: Village; Stream, Steep hill, Gentle hill, Woods, Wooded hill, Coast, Rough,
  Ploughed field. Forest: Woods; Stream, Marsh, Wooded hill. Hilly: Steep hill; Stream, Woods, Wooded
  hill. Steppe: Gentle hill; Stream, Rough, Woods. Dry: Rough; Dunes, Steep hill, Oasis. Marsh: Marsh;
  Woods, Stream, Coast. Delta: Coast; Marsh, Dunes, Village

### Requirement: [tgen.water] Streams and coasts
A Stream SHALL count as one of the pieces and have no number. A Coast counts as none of them. The step
"Pieces" has a "Coast" checkbox, checked and fixed for Delta, enabled when the topography has Coast as
an optional type and the score allows it, and otherwise off and disabled. It has a "Stream" checkbox,
disabled when the topography has no Stream, there is only one piece, or Coast is checked. While Stream
is checked, Coast is disabled.

#### Scenario: [tgen.water#either] A stream or a coast
- **GIVEN** the wizard at "Pieces" for a Marsh battlefield with the score 7 (5 pieces)
- **WHEN** "Stream" is checked, then unchecked, and "Coast" is checked
- **THEN** with "Stream" there are 4 numbered pieces and "Coast" is disabled, and with "Coast" there
  are 5 and "Stream" is disabled

#### Scenario: [tgen.water#delta] A delta always has a coast
- **GIVEN** the wizard at "Pieces" for a Delta battlefield with the score 5
- **THEN** "Coast" is checked and disabled, "Stream" is disabled, and there are 3 numbered pieces

### Requirement: [tgen.pieces] Choosing the pieces
The step "Pieces" SHALL list the numbered pieces, each with a Type: the topography's types except
Stream and Coast, the ones that would break a limit of `tgen.types` disabled. "Large pieces" is a list
from 0 to half of all the pieces, rounded down, starting at 0: that many, from number 1 on, are Large
and the rest Small. Piece 1 starts as the compulsory type (Marsh for Delta) and the others have none.
The step names no Shape: a piece is Edge or Ordinary only once a card is drawn (`tgen.layout`).

#### Scenario: [tgen.pieces#limits] An arable table
- **GIVEN** the wizard at "Pieces" for an Arable battlefield with 5 pieces and no stream
- **WHEN** the step is shown, and piece 2 is set to "Gentle hill"
- **THEN** piece 1 is "Village" and no other piece can be; no third piece can be "Gentle hill"
- **AND** "Large pieces" offers 0, 1 and 2, and no piece has a Shape

#### Scenario: [tgen.pieces#complete] When the step is complete
- **GIVEN** the wizard at "Pieces" for a Forest battlefield with 3 pieces and no stream
- **WHEN** piece 1 is set to "Marsh", piece 2 to "Marsh" and piece 3 to "Wooded hill", and piece 3 is
  then set to "Woods"
- **THEN** with three types and no Woods, "At least one piece must be Woods." shows and "Next" is
  disabled; with "Woods", "Next" is enabled

### Requirement: [tgen.pick] "Pick for me"
"Pick for me" on the step "Pieces" SHALL fill in the whole step at random, by the app's random source
(`dice.draw`), with choices the step allows and that complete it. Every legal value of "Large pieces"
and of an enabled "Stream" or "Coast" checkbox can come up, and so can every type the topography allows. It
can be used again and changed by hand after. It applies no command.

#### Scenario: [tgen.pick#legal] Always a legal set
- **GIVEN** each topography with each score from 2 to 12
- **WHEN** "Pick for me" is used 200 times on each
- **THEN** every result obeys `tgen.types`, `tgen.water` and `tgen.pieces` and enables "Next"
- **AND** over all the results of a topography, each of its types came up at least once

### Requirement: [tgen.card] The step "Card"
The step "Card" SHALL offer "Draw a card" (`card.draw`), and then show the card (`card.art`) with the
pieces laid out on it (`tgen.layout`), each as its outline in its category's colour with its number;
"Turn the card", for the player with the advantage to choose their base edge; and "Lay out again". A
card is drawn once: "Draw a card" is then gone. The card becomes the current card of `card.dialog`.

#### Scenario: [tgen.card#turn] Drawing, turning and laying out again
- **GIVEN** the wizard at "Card" with 3 pieces and no stream or coast
- **WHEN** "Draw a card" is clicked with the dice showing 1 and 1, then "Turn the card", then "Lay out
  again"
- **THEN** pieces 1, 2 and 3 are first in the boxes NW, NE and S of card 1, and then, both times, in
  SE, SW and N
- **AND** one `dice.roll` and no other command was applied

### Requirement: [tgen.layout] Laying out the areas
Each numbered area SHALL be laid out at its card location, an Edge piece at locations 1 and 5, the
card's half discs, else an Ordinary one. Positions are whole mm, at random within these rules: its
outline is inside the location's box and touches each side given, to within 1 mm; no two pieces of
the terrain overlap by more than 1 mm; an Edge piece lies on the table edge (`terrain.edge-place`); any
other faces 0, 900, 1800 or 2700. Locations without a piece are ignored.

#### Scenario: [tgen.layout#every-card] Every card, full of terrain
- **GIVEN** six pieces, the first three Large, and nothing else, a coast, or a stream in place of the
  sixth piece
- **WHEN** they are laid out on each of the 36 cards, turned and not, with 20 seeds each
- **THEN** every layout succeeds and obeys the rules of `tgen.layout` and `tgen.layout-water`

#### Scenario: [tgen.layout#half-discs] The card makes the edge pieces
- **GIVEN** the wizard at "Card" with five Small pieces, all "Woods", and no stream or coast
- **WHEN** card 1 is drawn, and then turned
- **THEN** piece 1 is a `half-oval` facing 900 with its flat side on x = -480, piece 5 is a `half-oval`
  facing 0 with its flat side on y = -320, and pieces 2, 3 and 4 are blobs
- **AND** turned, piece 1 faces 2700 with its flat side on x = 480, piece 5 faces 1800 with its flat
  side on y = 320, and pieces 2, 3 and 4 are still blobs

### Requirement: [tgen.layout-sizes] What the areas are like
Laid-out areas SHALL have the starting Height of `pack.terrain-fields`, and a whole-mm Width and
Depth drawn at random within `pack.terrain-sizes` and `pack.terrain-across`; after a failed try at the
layout, each is drawn again from its minimum up to its last value. An Ordinary Ploughed field or
Village is a `rounded-rect`, a hill of any kind or an Oasis an `oval`, and any other `blob-1`,
`blob-2` or `blob-3`, at random.

#### Scenario: [tgen.layout-sizes#examples] Three pieces
- **WHEN** a Large Ordinary "Village", a Small Ordinary "Marsh" and a Small Edge "Steep hill" are laid
  out
- **THEN** they are a `rounded-rect` 120 to 240 mm wide and 120 to 160 mm deep, a blob 80 to 160 mm
  wide and 80 to 120 mm deep and at least 80 mm across, and a `half-oval` 120 to 240 mm wide, 40 to
  80 mm deep and 30 mm tall

#### Scenario: [tgen.layout-sizes#smaller] Smaller after a failed try
- **GIVEN** a Large Ordinary "Village" 200 × 140 mm in a try at the layout that fails
- **WHEN** the next try draws its size
- **THEN** its Width is from 120 to 200 mm and its Depth from 120 to 140 mm

### Requirement: [tgen.layout-water] Laying out a stream or a coast
A coast SHALL be 2 MU deep and lie on the card's coast edge (`gallery.coast`). A stream SHALL be a
`river` 1 MU wide whose centre line starts and ends on the two box sides the card gives and stays in
those two boxes. Its footprint overlaps no other piece.

#### Scenario: [tgen.layout-water#stream] A stream on card 1
- **GIVEN** the wizard at "Card" with card 1, five numbered pieces and a stream
- **WHEN** the terrain is laid out
- **THEN** the stream's centre line starts at y = 320 with x from -480 to -160, ends at y = -320 with x
  from -480 to -160, and every point of it has x from -480 to -160
- **AND** its footprint, 20 mm wide, overlaps none of the five pieces

#### Scenario: [tgen.layout-water#coast] A coast on card 1
- **GIVEN** the wizard at "Card" with card 1 and a coast
- **WHEN** the terrain is laid out
- **THEN** the coast is a `shore` 640 × 40 mm at (460, 0) facing 2700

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
