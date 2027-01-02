# Spec Delta

## MODIFIED Requirements

### Requirement: [result.page] A finished game's page
To its players, a finished game's page SHALL show its name, its pack's name, the result, who finished it and when, as in
"Finished by Ana on 2 January 2027" in the browser's time zone, and the players it had when it finished, in the order
they joined. It has "Open table", unless it was finished in its room (`room.table`), "Reopen game" and "Remove from my games", and none of the other buttons. An abandoned
game reads "Finished on" and the date.

#### Scenario: [result.page#player] For a player in it
- **GIVEN** `Ana` finished the Triumph! game "Friday battle" of `Ana` and `Bo`, whose armies were both ready, on 2 January 2027 with
  "Bo won"
- **WHEN** `Bo` opens its page
- **THEN** it reads "Friday battle", "Triumph!", "Bo won", "Finished by Ana on 2 January 2027", `Ana` and `Bo`
- **AND** its buttons are "Open table", "Reopen game" and "Remove from my games"

#### Scenario: [result.page#free-seat] With a seat never taken
- **GIVEN** a finished Generic game for 4 that had two players
- **WHEN** one of them opens its page
- **THEN** it has no "Copy invite link" and doesn't read how many seats are taken
