## MODIFIED Requirements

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
