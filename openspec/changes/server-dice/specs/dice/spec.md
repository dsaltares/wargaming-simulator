# Spec Delta

## MODIFIED Requirements

### Requirement: [dice.draw] Results are drawn fairly
Results SHALL be drawn from a cryptographic random source, the browser's or, at a shared table,
the server's (`online.draw`), as unsigned 32-bit integers `u`: for each die in order, a face, then a heading for a Scatter die; then the seed. A
face is 1 + (`u` mod 6), drawing again while `u` ≥ 4294967292. A heading is `u` mod 3600,
drawing again while `u` ≥ 4294965600. The seed is `u`. So every face and every heading is
equally likely. A reroll draws faces only for the dice it picks.

#### Scenario: [dice.draw#order] Draw order and redraws
- **GIVEN** a random source that returns 4294967295, 9, 3601, 4294967000, 42 and 77, in that
  order
- **WHEN** a roll of one D6 and one Scatter die is drawn
- **THEN** the `dice.roll` args hold a D6 showing 4, a Scatter die showing face 2 with heading
  42, and seed 77

#### Scenario: [dice.draw#reroll] A reroll draws for the picked dice only
- **GIVEN** the game of `dice.reroll#failed` before the reroll, and a random source that
  returns 0, 11 and 5, in that order
- **WHEN** a reroll of the failed dice is drawn
- **THEN** the `dice.reroll` args are `which` `failed`, faces 1 and 6, and seed 5
