## MODIFIED Requirements

### Requirement: [camp.add-place] Where a new camp goes
Except during deployment (`battle.place-camp`), a new camp SHALL face 0 with its centre on the camera's
focus rounded to whole mm. If it would be off the table or overlap a stand of the game, it moves as
`clip.place-units` says. If there is no room, no command is applied and the message "No free space on
the table for this unit." is shown.

#### Scenario: [camp.add-place#aside] The focus is taken
- **GIVEN** a Triumph! game with one 40 × 15 mm stand at (0, 0) facing 0, and the camera's focus
  at (0, 0)
- **WHEN** a "Camp" is added with Width 4.0 and Depth 2.0
- **THEN** it is at (0, -30)

#### Scenario: [camp.add-place#no-room] No room for the camp
- **GIVEN** a Triumph! game on a 960 × 640 mm table whose only stand has a rect base 960 mm wide
  and 640 mm deep at (0, 0)
- **WHEN** a "Camp" is added
- **THEN** no command is applied and the message "No free space on the table for this unit." is
  shown
