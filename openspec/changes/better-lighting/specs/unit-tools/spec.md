## MODIFIED Requirements

### Requirement: [unit.coherency-warning] Out-of-coherency units are outlined
Every stand of a skirmish unit that is out of coherency in the game state SHALL be drawn with a
warning outline around its base, in the same red in every theme. No other stand has one. The
outline follows the game state, not a drag in progress.

#### Scenario: [unit.coherency-warning#outline] Outlines follow coherency
- **GIVEN** the default view of a game with the unit of `state.coherency#in`
- **WHEN** a `stand.move` moving its third stand to (300, 0) is applied, and then one moving it
  back to (80, 0)
- **THEN** no stand has a warning outline at first, all three do after the first move, and none
  does after the second
