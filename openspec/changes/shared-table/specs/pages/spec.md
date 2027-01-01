## MODIFIED Requirements

### Requirement: [page.addresses] Each page has its own address
The app SHALL show the home page at `/`, the table at `/play`, and the pages of `accounts`, `game-lobby`,
`shared-table` and `page.privacy` at the addresses those requirements give. Any other address shows "Page not found"
with a link to `/`. Every page can be opened directly, works with the browser's Back and Forward, and has the title
"Wargaming Simulator".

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

#### Scenario: [page.addresses#shared-table] A shared table
- **GIVEN** the production app and a signed-in player in one game
- **WHEN** that game's table is opened directly, and the browser's Back button is pressed after "Game page"
- **THEN** the table was shown both times, with the title "Wargaming Simulator" and no console errors

### Requirement: [page.header] The page header
Every page except `/play` and shared tables (`online.open`) SHALL have a header with the app's name, which links to
`/`. Signed out it also has "Sign in" and "Sign up". Signed in it has a button with the username instead, which opens
a menu with "Account" and "Sign out". A signed-in player without a username sees only "Sign out". Every page with the
header follows the theme (`theme.choice`).

#### Scenario: [page.header#signed-out] Signed out
- **WHEN** a signed-out browser opens `/`
- **THEN** the header holds "Wargaming Simulator", "Sign in" and "Sign up"

#### Scenario: [page.header#signed-in] Signed in
- **GIVEN** a signed-in player `Ana`
- **WHEN** they open `/` and click `Ana`
- **THEN** the menu reads "Account" and "Sign out", and the header has neither "Sign in" nor "Sign up"

#### Scenario: [page.header#no-username] No username yet
- **GIVEN** a signed-in player without a username
- **WHEN** they open `/privacy`
- **THEN** the header holds "Wargaming Simulator" and "Sign out"

#### Scenario: [page.header#theme] The chosen theme
- **GIVEN** the player chose Dark at `/play`, and the operating system prefers light
- **WHEN** they open `/`
- **THEN** the dark theme is applied

### Requirement: [page.privacy-games] What the privacy page says about games
`/privacy` SHALL also say that the server stores the online games a player is in, with the names they gave them and a
hash of a private game's password, and what each player did on a game's table and when; that deleting the account
leaves those steps in the game without the player; and that other signed-in players see a game's name and its
players' usernames.

#### Scenario: [page.privacy-games#content] What it says
- **WHEN** `/privacy` is opened
- **THEN** it names the games a player is in, their names, the hash of a game's password and what each player did on a
  game's table as stored, and says that other signed-in players see usernames and games' names
- **AND** it says that deleting the account leaves those steps in the game, without the player
