## MODIFIED Requirements

### Requirement: [unit.add-place] A new unit goes at the centre of the view
Adding a unit SHALL apply one `unit.add` with new IDs for the unit and each stand, all
facing 0, laid out in close order with the chosen files, or as `unit.skirmish-layout` says. The
layout's centre (`state.unit-centre`) goes on the camera's focus rounded to whole mm, and each
stand's centre is rounded to 0.1 mm (`state.integers`). A layout that would be off the table or
on a stand moves as `state.placement` says. The new unit becomes the only selected unit.

#### Scenario: [unit.add-place#focus] A regiment at the focus
- **GIVEN** a game with no stands and the camera's focus at (300, 200)
- **WHEN** a unit of 6 "Square 25 mm" stands in close order with 3 files is added
- **THEN** exactly one `unit.add` command is applied, adding a close-order unit with 3 files
  whose stands are at (275, 212.5), (300, 212.5), (325, 212.5), (275, 187.5), (300, 187.5) and
  (325, 187.5), all facing 0, each with a new 21-character ID
- **AND** the new unit is the only selected unit

#### Scenario: [unit.add-place#single] A single stand at a rounded focus
- **GIVEN** a game with no stands and the camera's focus at (300.4, 199.6)
- **WHEN** a unit of 1 "Round 32 mm" stand in skirmish is added
- **THEN** its stand is at (300, 200) with base `{ shape: "round", diameter: 32 }`

#### Scenario: [unit.add-place#nearest] Moved aside when the focus is taken
- **GIVEN** a new game with the camera's focus at (0, 0)
- **WHEN** a unit of 1 "Square 25 mm" stand is added
- **THEN** its stand is centred at (0, -25), touching the first stand

### Requirement: [unit.skirmish-layout] A new skirmish unit is staggered
A new skirmish unit's stands SHALL be laid out staggered (`state.stagger`) with the chosen
Files and chain, facing 0, with the layout's centre (the mean of its centres) on the camera's
focus as `state.stagger-place` says, then placed as `unit.add-place` says.

#### Scenario: [unit.skirmish-layout#gaps] Skirmish stands with gaps
- **GIVEN** a game with no stands and the camera's focus at (0, 0)
- **WHEN** a unit of 10 "Round 25 mm" stands in skirmish with Chain 1 in, Spread 9 in and
  Files 3 is added
- **THEN** the unit's formation is `{ type: "skirmish", chain: 25, spread: 229 }`
- **AND** its stands are in rows 32 mm apart, 37 mm apart in a row (25 mm plus a 12 mm gap):
  three at y = 32, at x = -37, 0 and 37; four at y = 0, at x = -55.5, -18.5, 18.5 and 55.5;
  and three at y = -32, at x = -37, 0 and 37

#### Scenario: [unit.skirmish-layout#files] Two files
- **GIVEN** a game with no stands and the camera's focus at (0, 0)
- **WHEN** a unit of 5 "Round 25 mm" stands in skirmish with Chain 1 in and Files 2 is added
- **THEN** its stands are at (-18.5, 19.2), (18.5, 19.2), (-37, -12.8), (0, -12.8) and
  (37, -12.8)
