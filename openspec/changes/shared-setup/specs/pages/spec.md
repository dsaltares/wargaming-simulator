# Spec Delta

## MODIFIED Requirements

### Requirement: [page.privacy-games] What the privacy page says about games
`/privacy` SHALL also say that the server stores the online games a player is in, with the names they gave them and a
hash of a private game's password, the army they chose in a game's room, and what each player did on a game's table and when; that deleting the account
leaves those steps in the game without the player; and that other signed-in players see a game's name and its
players' usernames.

#### Scenario: [page.privacy-games#content] What it says
- **WHEN** `/privacy` is opened
- **THEN** it names the games a player is in, their names, the hash of a game's password, the army chosen in its room and
  what each player did on a game's table as stored, and says that other signed-in players see usernames and games' names
- **AND** it says that deleting the account leaves those steps in the game, without the player
