## ADDED Requirements

### Requirement: [page.play-online] Play online
The home page SHALL also have a "Play online" link to `/games`, after "Play solo", signed in or out.

#### Scenario: [page.play-online#signed-in] To the games
- **GIVEN** a signed-in player with a username
- **WHEN** they open `/` and click "Play online"
- **THEN** `/games` is shown, and nothing loaded the 3D view's code

### Requirement: [page.privacy-games] What the privacy page says about games
`/privacy` SHALL also say that the server stores the online games a player is in, with the names they gave them and a
hash of a private game's password, and that other signed-in players see a game's name and its players' usernames.

#### Scenario: [page.privacy-games#content] What it says
- **WHEN** `/privacy` is opened
- **THEN** it names the games a player is in, their names and the hash of a game's password as stored, and says that
  other signed-in players see usernames and games' names

## MODIFIED Requirements

### Requirement: [page.addresses] Each page has its own address
The app SHALL show the home page at `/`, the table at `/play`, and the pages of `accounts`, `game-lobby` and
`page.privacy` at the addresses those requirements give. Any other address shows "Page not found" with a link to `/`.
Every page can be opened directly, works with the browser's Back and Forward, and has the title "Wargaming Simulator".

#### Scenario: [page.addresses#direct] Opened directly
- **GIVEN** the production app and a signed-out browser
- **WHEN** `/`, `/play`, `/sign-in`, `/sign-up`, `/forgot-password` and `/privacy` are each opened
- **THEN** each shows its own page, with the title "Wargaming Simulator" and no console errors

#### Scenario: [page.addresses#unknown] An unknown address
- **WHEN** `/nope` is opened and its link is clicked
- **THEN** the page read "Page not found", and then the home page is shown

#### Scenario: [page.addresses#back] Back
- **WHEN** "Sign in" is clicked on the home page and the browser's Back button is pressed
- **THEN** the home page is shown

#### Scenario: [page.addresses#games] The games pages
- **GIVEN** the production app and a signed-in player in one game
- **WHEN** `/games`, `/games/new` and that game's page are each opened directly
- **THEN** each shows its own page, with the title "Wargaming Simulator" and no console errors
