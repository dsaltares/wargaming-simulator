## MODIFIED Requirements

### Requirement: [token.label] The unit label lists tokens and wounds
The unit label (`unit.label`) SHALL read the unit's name, " — " and its player's name, with " — out of coherency" when that
applies, then each of the unit's tokens in catalogue order, as its name or, for a count above
1, its name, a space and the count, then "Wounds <n>" when the hovered stand has wounds, then
"Under <name>", or "Under <name> <number>", for each area token covering it (`loose.cover`), in
`looseTokens` order, all joined by " · ".

#### Scenario: [token.label#full] Tokens and wounds
- **GIVEN** the default view of a new game whose unit, "Unit 1", has `pinned` 2 and
  `activated` 1, and whose stand has 1 wound
- **WHEN** the pointer moves over the stand
- **THEN** the label reads "Unit 1 — Player 1 · Activated · Pinned 2 · Wounds 1"

#### Scenario: [token.label#incoherent] Out of coherency with a token
- **GIVEN** the game of `unit.label#incoherent` with "Skinks" carrying `fleeing` 1
- **WHEN** the pointer moves over its first stand
- **THEN** the label reads "Skinks — Player 1 — out of coherency · Fleeing"

#### Scenario: [token.label#covered] Under a blast and smoke
- **GIVEN** the default view of a new game whose unit, "Unit 1", has `pinned` 2, with a blast
  numbered 2 at (30, 0), then an objective at (0, -30) and a smoke at (0, 30), in that order
- **WHEN** the pointer moves over the stand's centre
- **THEN** the label reads "Unit 1 — Player 1 · Pinned 2 · Under Blast 2 · Under Smoke"
