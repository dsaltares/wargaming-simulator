# pages Specification

## Purpose

The pages of the app and their addresses: the home page, the table, the account pages and the privacy page,
and the header they share.

## Requirements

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

### Requirement: [page.table] The table's page
`/play` SHALL show the toolbar and the 3D view (`shell.toolbar`, `table.render`). Where another requirement says that
the app loads or the page is reloaded, and doesn't name another page, it means this one. It works without
an account, asks for none, and is the same signed in or out.

#### Scenario: [page.table#no-account] Playing without an account
- **GIVEN** a signed-out browser with no saved game
- **WHEN** `/play` is opened
- **THEN** the toolbar and a new game are shown, and no page or dialog asks the player to sign in

#### Scenario: [page.table#api-down] The accounts don't answer
- **GIVEN** every request to `/api/` fails
- **WHEN** `/play` is opened
- **THEN** the toolbar and a new game are shown, with no message

### Requirement: [page.home] The home page
The home page SHALL show the app's name, one sentence on what it is, and a "Play solo" link to `/play`, signed in or
out. It doesn't load the 3D view's code. If the server doesn't say whether the player is signed in, it is shown
as signed out.

#### Scenario: [page.home#play] Play solo
- **GIVEN** the production app
- **WHEN** `/` is opened and "Play solo" is clicked
- **THEN** `/` had no canvas, and `/play` is shown with the 3D view

#### Scenario: [page.home#light] Without the 3D code
- **GIVEN** the production app
- **WHEN** `/` is opened, and then "Play solo" is clicked
- **THEN** the click loads script files that `/` had not loaded, and one of them holds the 3D renderer

#### Scenario: [page.home#api-down] The accounts don't answer
- **GIVEN** every request to `/api/` fails
- **WHEN** `/` is opened
- **THEN** it shows "Play solo" and "Sign in"

### Requirement: [page.leave] Going home from the table
"Home" in the "Game" menu SHALL open `/` without asking anything, and going back to the table restores the game from
the autosave (`autosave.restore`), with its history.

#### Scenario: [page.leave#keeps] The game is still there
- **GIVEN** the production app, where the only stand of a new game was moved to (100, 0)
- **WHEN** "Home" is chosen in the "Game" menu, and then "Play solo" is clicked
- **THEN** the home page was shown with no dialog, the stand is at (100, 0), and "Undo" is enabled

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

### Requirement: [page.privacy] The privacy page
`/privacy` SHALL say what is stored about an account, that Resend delivers the emails, that one cookie keeps the player
signed in and another lasts at most 5 minutes during a Google sign-in, that solo games stay in the browser, how to
delete the account, that backups can keep deleted data for up to 7 months, and where to ask: the project's GitHub
issues. Stored are the email address, the username, a hash of the password, and each session's IP address and
browser. `/sign-up` links to it.

#### Scenario: [page.privacy#content] What it says
- **WHEN** `/privacy` is opened from the link on `/sign-up`
- **THEN** it names the email address, the username, the password's hash, the IP address and the browser as
  what is stored, and holds "Resend", "cookie" and "7 months"
- **AND** it links to `/account` and to `https://github.com/dsaltares/wargaming-simulator/issues`

#### Scenario: [page.privacy#cookie] The only cookie
- **WHEN** a player signs up, confirms, signs in, and opens every page
- **THEN** the only cookie left in the browser is the session's, and page scripts can't read it

#### Scenario: [page.privacy#google-cookie] After Google
- **WHEN** a player signs in with Google, and, in another browser, cancels at Google
- **THEN** the first browser has only the session's cookie and the second has none

### Requirement: [page.play-online] Play online
The home page SHALL also have a "Play online" link to `/games`, after "Play solo", signed in or out.

#### Scenario: [page.play-online#signed-in] To the games
- **GIVEN** a signed-in player with a username
- **WHEN** they open `/` and click "Play online"
- **THEN** `/games` is shown, and nothing loaded the 3D view's code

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

### Requirement: [page.privacy-google] What the privacy page says about Google
`/privacy` SHALL also say that using Google sign-in tells Google that the player uses this app, that the server then
stores the address and Google's ID for the account, and no name, picture or access to anything at Google, and that
disconnecting Google or deleting the account removes that ID. `/sign-in` links to `/privacy` too.

#### Scenario: [page.privacy-google#content] What it says
- **WHEN** `/privacy` is opened from the link on `/sign-in`
- **THEN** it names Google's ID for the account as stored, says that the name and picture aren't, and says that
  disconnecting Google or deleting the account removes the ID

### Requirement: [page.privacy-results] What the privacy page says about results
`/privacy` SHALL also say that the server stores a finished game's result, who finished it and when, and who played;
that only its players see them; that it is kept until each of them has removed it or deleted their account; and that
deleting the account puts "Deleted player" in its place.

#### Scenario: [page.privacy-results#content] What it says
- **WHEN** `/privacy` is opened
- **THEN** it names a finished game's result, who finished it, when, and who played as stored, and says that only its
  players see them and how long they are kept
- **AND** it holds "Deleted player"
