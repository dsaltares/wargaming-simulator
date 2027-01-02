# Spec Delta

## ADDED Requirements

### Requirement: [page.privacy-results] What the privacy page says about results
`/privacy` SHALL also say that the server stores a finished game's result, who finished it and when, and who played;
that only its players see them; that it is kept until each of them has removed it or deleted their account; and that
deleting the account puts "Deleted player" in its place.

#### Scenario: [page.privacy-results#content] What it says
- **WHEN** `/privacy` is opened
- **THEN** it names a finished game's result, who finished it, when, and who played as stored, and says that only its
  players see them and how long they are kept
- **AND** it holds "Deleted player"

## MODIFIED Requirements

### Requirement: [page.addresses] Each page has its own address
The app SHALL show the home page at `/`, the table at `/play`, and the pages of `accounts`, `game-lobby`,
`shared-table`, `game-results` and `page.privacy` at the addresses those requirements give. Any other address shows
"Page not found" with a link to `/`. Every page can be opened directly, works with the browser's Back and Forward, and
has the title "Wargaming Simulator".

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

#### Scenario: [page.addresses#past-games] The past games
- **GIVEN** the production app and a signed-in player with one finished game
- **WHEN** `/games/past` and that game's page are each opened directly
- **THEN** each shows its own page, with the title "Wargaming Simulator" and no console errors
