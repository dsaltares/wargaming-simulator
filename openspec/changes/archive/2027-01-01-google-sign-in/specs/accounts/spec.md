## ADDED Requirements

### Requirement: [account.google] Continue with Google
`/sign-in` and `/sign-up` SHALL have a "Continue with Google" button, which opens Google in the same tab and lets the
player pick one of their Google accounts each time. Coming back signs the player in and opens the page `account.return`
names. A Google account used here before signs in to the same account, even if its address at Google has changed.
One that is new here, with an address no account has, gets a new confirmed account with that address, and no
email is sent.

#### Scenario: [account.google#new] A new player
- **GIVEN** no account for `ana@example.com`
- **WHEN** "Continue with Google" is clicked on `/sign-up`, and Google answers with `Ana@Example.com`
- **THEN** the browser is signed in and shows `/username`, and no email was sent
- **AND** after choosing `Ana`, `/account` shows `ana@example.com`

#### Scenario: [account.google#again] Signing in again
- **GIVEN** the player `Ana`, whose account was made with Google
- **WHEN** they sign out, and click "Continue with Google" on `/sign-in` with the same Google account
- **THEN** the browser shows `/`, signed in as `Ana`

#### Scenario: [account.google#address-changed] The address changed at Google
- **GIVEN** the player `Ana`, whose account was made with Google as `ana@example.com`
- **WHEN** they sign in with the same Google account, whose address is now `ana@new.example`
- **THEN** they are signed in as `Ana`, and `/account` still shows `ana@example.com`

#### Scenario: [account.google#next] Back to the page that asked
- **GIVEN** a signed-out browser, and the player `Ana`, who uses Google
- **WHEN** `/account` is opened, and `Ana` clicks "Continue with Google" and comes back
- **THEN** the browser shows `/account`

#### Scenario: [account.google#picker] Choosing the Google account
- **WHEN** "Continue with Google" is clicked
- **THEN** the browser opens an address at `https://accounts.google.com/` that holds `prompt=select_account` and asks
  for the scopes `openid`, `email` and `profile` and no other

### Requirement: [account.google-match] An address that has an account
When a Google account new to the app has the address of a confirmed account, coming back from Google SHALL connect it to
that account and sign in to it. The username, password and other sessions stay as they were.

#### Scenario: [account.google-match#both] Two ways into one account
- **GIVEN** the player `Ana`, confirmed as `ana@example.com` with the password `correct horse battery`
- **WHEN** they use "Continue with Google" as `ana@example.com`
- **THEN** they are signed in as `Ana`, and `/account` shows Google as connected
- **AND** signing in with `ana@example.com` and `correct horse battery` still works

#### Scenario: [account.google-match#race] Two tabs at once
- **GIVEN** the same player, with Google not connected
- **WHEN** two sign-ins with the same Google account come back at the same time
- **THEN** the account has one connection to Google, and the next "Continue with Google" signs in as `Ana`

### Requirement: [account.google-unconfirmed] An address never confirmed
When the address is that of an account that was never confirmed, coming back from Google SHALL confirm the account, connect
Google to it, remove its password and sign in to it.

#### Scenario: [account.google-unconfirmed#takeover] Someone else typed the address
- **GIVEN** someone signed up with `ana@example.com` and the password `another good password`, and never confirmed it
- **WHEN** the owner uses "Continue with Google" as `ana@example.com`
- **THEN** the owner is signed in and shown `/username`
- **AND** signing in with `another good password` shows "That email and password don't match an account"

### Requirement: [account.google-failed] When Google doesn't sign the player in
Cancelling at Google SHALL open `/sign-in` with no message. Any other failure, such as an altered answer, one that comes
after more than 5 minutes, or a new Google account whose address Google hasn't verified, opens `/sign-in` with
"Google sign-in didn't work. Try again." Neither starts a session, creates an account or connects anything. `/sign-in` keeps its
`next` when the answer can still be matched to the sign-in that was started.

#### Scenario: [account.google-failed#cancel] Cancelled
- **GIVEN** a signed-out browser at `/sign-in?next=%2Faccount`
- **WHEN** "Continue with Google" is clicked and the player cancels at Google
- **THEN** the browser shows `/sign-in?next=%2Faccount` without the message, signed out, and signing in there opens
  `/account`

#### Scenario: [account.google-failed#altered] An altered answer
- **WHEN** Google's answer arrives with its `state` changed, and, separately, 6 minutes after the sign-in started
- **THEN** both show `/sign-in` with the message, and there is no session and no new account

#### Scenario: [account.google-failed#refused] Google refuses the code
- **GIVEN** Google answers 500 when the server exchanges the code
- **WHEN** the player comes back from Google
- **THEN** the browser shows `/sign-in` with the message, and there is no session

#### Scenario: [account.google-failed#unverified] An address Google hasn't verified
- **GIVEN** a confirmed account for `ana@example.com`, and none for `bo@example.com`
- **WHEN** Google answers, in turn, with each address marked as not verified, for Google accounts new here
- **THEN** both show `/sign-in` with the message, there is no session, and no account was created or changed

### Requirement: [account.google-password] An account without a password
An account made with Google SHALL have no password until its player sets one with `/forgot-password`, which works as for any
account. Until then, signing in with its address and any password shows "That email and password don't match an
account". After that, both ways sign in.

#### Scenario: [account.google-password#set] Setting one
- **GIVEN** the player `Ana`, whose account was made with Google as `ana@example.com`
- **WHEN** they sign in with `ana@example.com` and `correct horse battery`, then set that password with the link that
  `/forgot-password` sends, and then sign in with it
- **THEN** the first try showed the message, and the second signs in as `Ana`
- **AND** "Continue with Google" still signs in as `Ana`

#### Scenario: [account.google-password#sign-up] Signing up with its address
- **GIVEN** the same account, still without a password
- **WHEN** someone signs up with `ana@example.com` and a password
- **THEN** the page reads "Check your email", the only email sent is "You already have an account", and that
  password doesn't sign in

### Requirement: [account.google-connect] Connecting Google
With Google not connected, `/account` SHALL have a "Connect Google" button, which opens Google and comes back to `/account`
with Google connected. It connects only a Google account with the account's own address, verified by Google and not
connected to another account. Otherwise nothing changes, and `/account` shows why. Cancelling at Google shows no
message.

#### Scenario: [account.google-connect#connect] Connected
- **GIVEN** the player `Ana`, `ana@example.com`, signed in with a password 30 days ago
- **WHEN** they click "Connect Google" and choose the Google account `Ana@Example.com`
- **THEN** `/account` shows Google as connected, and "Continue with Google" then signs in as `Ana`

#### Scenario: [account.google-connect#other-address] Another address
- **WHEN** `Ana` chooses the Google account `ana@other.example` instead
- **THEN** `/account` shows "That Google account has a different email address" and "Connect Google"
- **AND** "Continue with Google" with that Google account doesn't sign in as `Ana`

#### Scenario: [account.google-connect#taken] Another player's Google account
- **GIVEN** a Google account connected to the player `Bo`, whose address at Google is now `ana@example.com`
- **WHEN** `Ana` chooses it
- **THEN** `/account` shows "That Google account is connected to another account", and it still signs in as `Bo`

#### Scenario: [account.google-connect#failed] Cancelled or failed
- **WHEN** `Ana` cancels at Google, and, separately, Google answers 500 when the server exchanges the code
- **THEN** both show `/account` with "Connect Google", the first with no message and the second with "Connecting
  Google didn't work. Try again."

### Requirement: [account.google-disconnect] Disconnecting Google
With Google connected, `/account` SHALL have a "Disconnect Google" button instead. Without a password it is disabled, with
"Set a password first" next to it, and the server refuses too. Disconnecting takes effect at once and keeps every session.
"Continue with Google" with the same address connects it again (`account.google-match`).

#### Scenario: [account.google-disconnect#disconnect] Disconnected
- **GIVEN** the player `Ana`, with a password and Google, signed in 30 days ago
- **WHEN** they click "Disconnect Google"
- **THEN** `/account` shows "Connect Google", they are still signed in, and their password still signs in
- **AND** the database holds no Google ID for the account

#### Scenario: [account.google-disconnect#only-way] The only way in
- **GIVEN** a player whose account was made with Google and has no password
- **WHEN** they open `/account`, and the server is then asked to disconnect Google
- **THEN** the button is disabled next to "Set a password first", the server refuses, and Google still signs in

### Requirement: [account.google-stored] What is kept from Google
The server SHALL keep only Google's ID for the account, and the address when it makes an account. It keeps no name,
picture or token from Google, and never logs them.

#### Scenario: [account.google-stored#rows] What the database holds
- **GIVEN** a Google account with the name `Ana Real`, a picture, and tokens in Google's answers
- **WHEN** it makes an account, signs in again, and is connected again by the server after it was already connected
- **THEN** no row of any table and no line of the server's output holds that name, the picture's address or a token,
  and the account's row for Google holds Google's ID

### Requirement: [account.google-limits] Limits on Google sign-ins
In production the server SHALL refuse to start more than 5 Google sign-ins from one IP address in a minute. The page then
shows "Too many attempts. Try again later." They are counted apart from the sign-ins of `account.limits-total`.

#### Scenario: [account.google-limits#start] The sixth in a minute
- **GIVEN** a production server with Google's settings
- **WHEN** one IP address starts 6 Google sign-ins within a minute, and then signs in with a right email and password
- **THEN** the sixth shows "Too many attempts. Try again later.", and the last signs in

## MODIFIED Requirements

### Requirement: [account.username-choose] Choosing a username
`/username` SHALL ask a signed-in player who has no username for one, and "Continue" saves it and opens its `next`, by the
rules of `account.return`, or `/` without one. Until then, every page except `/play`, `/privacy`, `/forgot-password` and
`/reset-password` sends that player to `/username`, with the page's path as `next` unless it is `/`. A player who has
a username and opens `/username` goes to `/account`.

#### Scenario: [account.username-choose#first] Straight after confirming
- **GIVEN** a player who has just confirmed their address
- **WHEN** they enter `Ana` and click "Continue"
- **THEN** the browser shows `/`, signed in as `Ana`

#### Scenario: [account.username-choose#required] Skipping it
- **GIVEN** a signed-in player without a username
- **WHEN** they open `/`, `/account`, `/play` and `/privacy`
- **THEN** the first two show `/username`, and the last two show the page asked for

#### Scenario: [account.username-choose#done] Already chosen
- **GIVEN** a signed-in player with a username
- **WHEN** they open `/username`
- **THEN** the browser shows `/account`

#### Scenario: [account.username-choose#invite] Invited by a friend
- **GIVEN** the invite link of a private game with a free seat, and a signed-out browser
- **WHEN** the link is opened, a new player uses "Continue with Google", and chooses the username `Bo`
- **THEN** the game's page is shown with "Join" and no password field

#### Scenario: [account.username-choose#foreign] A `next` of another site
- **GIVEN** a signed-in player without a username
- **WHEN** they open `/username?next=https%3A%2F%2Fevil.test` and choose `Ana`
- **THEN** the browser shows `/`

### Requirement: [account.page] The account page
`/account` SHALL need an account, and show its email address, the username in a field with a "Save" button, a
"Change password" link to `/forgot-password`, which reads "Set a password" for an account without one, whether
Google is connected, "Sign out" and "Delete account…". A player's email address is never sent to anyone else.

#### Scenario: [account.page#content] What it shows
- **GIVEN** a signed-in player with the address `ana@example.com` and the username `Ana`
- **WHEN** `/account` is opened
- **THEN** it shows `ana@example.com`, the field "Username" reading `Ana`, "Change password", "Sign out" and
  "Delete account…"

#### Scenario: [account.page#google] An account made with Google
- **GIVEN** a signed-in player whose account was made with Google and has no password
- **WHEN** `/account` is opened
- **THEN** it shows "Set a password", which links to `/forgot-password`, and "Disconnect Google", and not "Change
  password"

### Requirement: [account.delete-all] What deleting removes
Deleting an account SHALL remove at once its email address, username, password, connection to Google, sessions and unused
links from the database. The address, username and Google account can be used again straight away.

#### Scenario: [account.delete-all#nothing-left] Nothing is left
- **GIVEN** the player `Ana`, `ana@example.com`, signed in in two browsers, with an unused reset link
- **WHEN** they delete the account in the first browser
- **THEN** no row of any table holds the account's ID, address or username
- **AND** the second browser is signed out at its next page load, and the reset link reads "That link doesn't
  work any more"

#### Scenario: [account.delete-all#again] Signing up again
- **GIVEN** that account was deleted
- **WHEN** someone signs up with `ana@example.com`, confirms it and chooses `Ana`
- **THEN** they get a new account with that username

#### Scenario: [account.delete-all#google] With Google connected
- **GIVEN** the player `Ana`, with Google connected
- **WHEN** they delete the account
- **THEN** no row of any table holds Google's ID for it
- **AND** "Continue with Google" with the same Google account makes a new account, which asks for a username

#### Scenario: [account.delete-all#connecting] While connecting Google
- **GIVEN** the player `Ana`, without Google, who clicked "Connect Google" in one tab and is still at Google there
- **WHEN** they delete the account in another tab, and then choose a Google account in the first
- **THEN** the first tab shows `/sign-in`, there is no session, and no row of any table holds the account's ID or that
  Google account's ID
