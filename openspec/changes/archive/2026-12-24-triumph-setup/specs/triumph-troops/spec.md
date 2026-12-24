## MODIFIED Requirements

### Requirement: [troop.add-place] Where new troops go
Except during deployment (`battle.place-troops`), new troops SHALL stand in a row, facing 0, each
touching the next, the first one leftmost, with the row's centre on the camera's focus rounded to whole
mm. If a stand would be off the table or overlap a stand of the game, the row moves as
`clip.place-units` says. If there is no room, no command is applied and the message "No free space on
the table for this unit." is shown.

#### Scenario: [troop.add-place#row] A row about the focus
- **GIVEN** a new Triumph! game with the camera's focus at (0.4, -200)
- **WHEN** 4 stands of "Spear" are added
- **THEN** the stands are at (-60, -200), (-20, -200), (20, -200) and (60, -200), in that order,
  all facing 0

#### Scenario: [troop.add-place#aside] The focus is taken
- **GIVEN** a Triumph! game with one 40 × 15 mm stand at (0, 0) facing 0, and the camera's focus
  at (0, 0)
- **WHEN** 2 stands of "Knights" are added
- **THEN** they are at (-20, -25) and (20, -25)

#### Scenario: [troop.add-place#no-room] No room for the row
- **GIVEN** a Triumph! game on a 960 × 640 mm table whose only stand has a rect base 960 mm wide
  and 640 mm deep at (0, 0)
- **WHEN** 1 stand of "Archers" is added
- **THEN** no command is applied and the message "No free space on the table for this unit." is
  shown
