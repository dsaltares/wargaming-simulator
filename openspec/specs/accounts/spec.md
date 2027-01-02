# accounts Specification

## Purpose

A player's account: signing up with an email address and a password, proving the address, signing in and
out, the public username, and deleting it all again.

## Requirements

### Requirement: [account.sign-up] Signing up with an email address
`/sign-up` SHALL ask for "Email", "Password" and "Repeat password". The email is trimmed and lowercased, and
must be an email address; the password has 12 to 128 characters. "Create account" then creates an unconfirmed
account, sends it the confirmation email and shows "Check your email" with the address. The player isn't
signed in. With an invalid field nothing is sent, and a message shows under it.

#### Scenario: [account.sign-up#new] A new account
- **GIVEN** no account for `ana@example.com`
- **WHEN** ` Ana@Example.com ` and the password `correct horse battery`, twice, are submitted
- **THEN** the page reads "Check your email" and names `ana@example.com`
- **AND** one email with the subject "Confirm your email address" goes to `ana@example.com`
- **AND** the browser has no session

#### Scenario: [account.sign-up#invalid] Invalid fields
- **WHEN** the form is submitted, in turn, with the email `ana`, with an 11-character password twice, with a
  129-character password twice, and with two different 12-character passwords
- **THEN** the messages are, in turn, "Enter an email address", "Use at least 12 characters", "Use at most
  128 characters" and "The passwords don't match"
- **AND** no account is created and no email is sent

### Requirement: [account.taken] Signing up doesn't reveal who has an account
Signing up with an address that already has an account, confirmed or not, SHALL show the same page as a new
one and change nothing in that account. Its address gets the email "You already have an account" instead, with
links to `/sign-in` and `/forgot-password`.

#### Scenario: [account.taken#same-page] An address with an account
- **GIVEN** a confirmed account for `ana@example.com` with the password `correct horse battery`
- **WHEN** someone signs up with `ana@example.com` and the password `another good password`
- **THEN** the page reads "Check your email" and names `ana@example.com`, as for a new account
- **AND** the only email sent has the subject "You already have an account"
- **AND** signing in works with `correct horse battery` and not with `another good password`

### Requirement: [account.confirm] Confirming the address
The link in the confirmation email SHALL work for 1 hour. Following it confirms the address, signs the player
in in that browser and opens `/username`. A link that has expired or was altered opens `/sign-in` with the
message "That link doesn't work any more. Sign in to get a new one."

#### Scenario: [account.confirm#link] Following the link
- **GIVEN** an account for `ana@example.com` that was just created
- **WHEN** the link in its email is opened
- **THEN** the browser is signed in and shows `/username`

#### Scenario: [account.confirm#expired] An old or altered link
- **WHEN** a link sent 61 minutes ago is opened, and, separately, a new link with its last character changed
- **THEN** both show `/sign-in` with the message, the account is still unconfirmed, and there is no session

#### Scenario: [account.confirm#again] The link opened a second time
- **GIVEN** a link that was followed 5 minutes ago
- **WHEN** it is opened in another browser
- **THEN** that browser shows `/sign-in` and has no session

### Requirement: [account.resend] Sending the confirmation again
"Check your email" SHALL have a "Send it again" button, which sends the unconfirmed account a new
confirmation email and then reads "Sent". The page looks the same whether or not the address has an account
to confirm.

#### Scenario: [account.resend#again] A second email
- **GIVEN** "Check your email" for a new account
- **WHEN** "Send it again" is clicked and the link in the second email is opened
- **THEN** the button read "Sent", and the browser is signed in

#### Scenario: [account.resend#confirmed] Nothing to confirm
- **GIVEN** "Check your email", reached by signing up with a confirmed account's address
- **WHEN** "Send it again" is clicked
- **THEN** the button reads "Sent" and no confirmation email is sent

### Requirement: [account.sign-in] Signing in
`/sign-in` SHALL ask for "Email" and "Password" and, when both are right and the address is confirmed, start a
session in that browser and open `/`. A wrong password and an unknown address both show "That email and
password don't match an account". The right password for an unconfirmed address shows "Check your email"
instead. The page links to `/sign-up` and `/forgot-password`.

#### Scenario: [account.sign-in#right] Right email and password
- **GIVEN** a confirmed account for `ana@example.com` with the username `Ana`
- **WHEN** `ANA@example.com` and its password are submitted
- **THEN** the browser shows `/`, signed in as `Ana`

#### Scenario: [account.sign-in#wrong] Wrong password or unknown address
- **WHEN** a wrong password for `ana@example.com` is submitted, and then any password for
  `nobody@example.com`
- **THEN** both show "That email and password don't match an account", and there is no session

#### Scenario: [account.sign-in#unconfirmed] An address not yet confirmed
- **GIVEN** an unconfirmed account for `bo@example.com`
- **WHEN** its right password is submitted, and then a wrong one
- **THEN** the right one shows "Check your email" with `bo@example.com` and starts no session, and the wrong
  one shows "That email and password don't match an account"

### Requirement: [account.return] Going back to the page that asked
A page that needs an account SHALL send a signed-out visitor to `/sign-in?next=<its path>`, and signing in
there opens that path. A `next` that isn't a path of this app is ignored. A player who is already signed in
and opens `/sign-in` or `/sign-up` goes to `/`.

#### Scenario: [account.return#account] Back to the account page
- **GIVEN** a signed-out browser and a confirmed account with a username
- **WHEN** `/account` is opened and the player signs in
- **THEN** the browser showed `/sign-in?next=%2Faccount`, and then `/account`

#### Scenario: [account.return#foreign] A `next` of another site
- **WHEN** the player signs in at `/sign-in?next=https%3A%2F%2Fevil.test`, and, separately, at
  `/sign-in?next=%2F%2Fevil.test` and `/sign-in?next=%2F%5Cevil.test`
- **THEN** each time the browser shows `/`

#### Scenario: [account.return#signed-in] Already signed in
- **GIVEN** a signed-in player with a username
- **WHEN** `/sign-in` and then `/sign-up` are opened
- **THEN** both times the browser shows `/`

### Requirement: [account.session] Staying signed in
A session SHALL last 400 days from the last day a page other than `/play` was opened in that browser, and
survive a server restart. A browser whose session has ended is signed out.

#### Scenario: [account.session#restart] The server restarts
- **GIVEN** a signed-in browser
- **WHEN** the server is stopped and started again with the same database, and `/` is reloaded
- **THEN** the browser is still signed in

#### Scenario: [account.session#renewed] Renewed by use
- **GIVEN** a session started on day 0
- **WHEN** `/` is opened on day 300, on day 600 and on day 1001
- **THEN** the browser is signed in on days 300 and 600, and signed out on day 1001

### Requirement: [account.sign-out] Signing out
"Sign out" SHALL end the session of that browser only, and open `/`.

#### Scenario: [account.sign-out#one-browser] Two browsers
- **GIVEN** a player signed in in two browsers
- **WHEN** "Sign out" is chosen in the first and both pages are reloaded
- **THEN** the first is signed out, even if its old session cookie is put back, and the second is still signed
  in

### Requirement: [account.forgot] Asking for a password reset
`/forgot-password` SHALL ask for "Email", and "Email me a link" shows, for any address, "If that address has an
account, a link is on its way. It works once, for 1 hour." An account with that address, confirmed or not, gets
the email "Reset your password". The page works signed in or out.

#### Scenario: [account.forgot#known] An address with an account
- **GIVEN** an account for `ana@example.com`
- **WHEN** `ana@example.com` is submitted
- **THEN** the page shows that message, and one email with the subject "Reset your password" goes to
  `ana@example.com`

#### Scenario: [account.forgot#unknown] An address without one
- **WHEN** `nobody@example.com` is submitted
- **THEN** the page shows the same message, and no email is sent

### Requirement: [account.reset] Setting a new password
The link in the reset email SHALL open `/reset-password`, which asks for the new password twice, with the
rules of `account.sign-up`. Setting it replaces the old one, confirms the address, ends every session of the
account and opens `/sign-in` with "Your password was changed". The link works once, for 1 hour; after that the
page reads "That link doesn't work any more" and links to `/forgot-password`.

#### Scenario: [account.reset#set] A new password
- **GIVEN** a player signed in in another browser, and a reset link they just asked for
- **WHEN** the link is opened and `another good password` is set
- **THEN** `/sign-in` shows "Your password was changed", the old password no longer signs in, the new one does,
  and the other browser is signed out

#### Scenario: [account.reset#used] A used or old link
- **WHEN** a link that already set a password is used again, and, separately, one sent 61 minutes ago
- **THEN** both read "That link doesn't work any more", and the password is unchanged

#### Scenario: [account.reset#confirms] An unconfirmed address
- **GIVEN** an account that was never confirmed
- **WHEN** its password is reset through the link, and the player signs in with the new one
- **THEN** the player is signed in

### Requirement: [account.username-rules] What a username can be
A username SHALL have 3 to 20 characters, each a letter from A to Z in either case, a digit, `_` or `-`. It keeps
the case it was typed in, but two usernames that differ only in case are the same one, and no two accounts
have the same. The server refuses a username that breaks these rules, whatever the page allowed.

#### Scenario: [account.username-rules#format] Allowed and refused
- **WHEN** `Ana`, `x_1-Y` and a 20-character username are tried, and then `An`, a 21-character one, `Ana P`,
  `José` and an empty one
- **THEN** the first three are allowed, and each of the others is refused with "Use 3 to 20 letters, digits, _
  or -"

#### Scenario: [account.username-rules#same] Same name in another case
- **GIVEN** an account with the username `Ana`
- **WHEN** another player tries `ANA`
- **THEN** it is refused with "That username is taken"

#### Scenario: [account.username-rules#race] Two players at once
- **WHEN** two players without a username ask for `Ana` at the same time
- **THEN** exactly one gets it, and the other is told "That username is taken"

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

### Requirement: [account.rename] Changing the username
"Save" on the account page SHALL change the username, by the rules of `account.username-rules`, and read "Saved".
The old one is free at once. A player can change only the case of their own.

#### Scenario: [account.rename#frees] The old name is free
- **GIVEN** a player `Ana`, and a player with no username
- **WHEN** the first saves `Anabel`, and then the second chooses `ana`
- **THEN** the page header shows `Anabel` to the first, and the second gets `ana`

#### Scenario: [account.rename#case] Only the case
- **GIVEN** a player `ana`
- **WHEN** they save `ANA`
- **THEN** their username is `ANA`

#### Scenario: [account.rename#taken] Someone else's name
- **GIVEN** the players `Ana` and `Bo`
- **WHEN** `Bo` saves `ana`
- **THEN** the page shows "That username is taken", and their username is still `Bo`

### Requirement: [account.delete] Deleting the account
"Delete account…" SHALL open a dialog that says the deletion is immediate and can't be undone, and asks for the
username. "Delete account" is enabled only while the field holds exactly the username, case included, and the
server checks it again. Deleting signs the player out and opens `/` with the message "Your account was deleted".

#### Scenario: [account.delete#confirm] Typing the username
- **GIVEN** a signed-in player `Ana` with the dialog open
- **WHEN** they type `ana`, then `Ana`, and click "Delete account"
- **THEN** the button was disabled at `ana` and enabled at `Ana`
- **AND** the browser shows `/`, signed out, with "Your account was deleted"

#### Scenario: [account.delete#server] A request with the wrong username
- **GIVEN** a signed-in player `Ana`
- **WHEN** the server is asked to delete their account with the username `Bo`
- **THEN** it refuses, and the account still exists

#### Scenario: [account.delete#cancel] Changing one's mind
- **WHEN** `Ana` is typed and the dialog is closed with "Cancel"
- **THEN** the account still exists and the player is signed in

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

### Requirement: [account.secrets] Passwords are never stored
The database SHALL hold a password only as a salted hash made to be slow to guess, and the server never logs
one.

#### Scenario: [account.secrets#hash] What the database holds
- **WHEN** two accounts sign up with the password `correct horse battery`, and one signs in
- **THEN** neither the database's files nor the server's output contain that text, and the two stored hashes
  differ

### Requirement: [account.limits] Limits on emails
In production the server SHALL send an address at most 3 reset emails an hour, and at most 3 of the confirmation
and "You already have an account" emails together. It counts every request, a sign-up included, whether or not
the address has an account. Over the limit nothing is sent: "Send it again" and "Email me a link" show "Too many
attempts. Try again later.", and a sign-up shows its usual page.

#### Scenario: [account.limits#address] Four requests for one address
- **GIVEN** a production server and an account for `ana@example.com`
- **WHEN** a reset is asked for 4 times in a minute for `ana@example.com`, and 4 times for
  `nobody@example.com`, each from a different IP address
- **THEN** the fourth request of each shows "Too many attempts. Try again later."
- **AND** 3 emails were sent, and 61 minutes after the first request a new one is sent

#### Scenario: [account.limits#notice] Four sign-ups with a taken address
- **GIVEN** a production server and an account for `ana@example.com`
- **WHEN** someone signs up with `ana@example.com` 4 times in a minute, each from a different IP address
- **THEN** each shows "Check your email", and 3 emails were sent

#### Scenario: [account.limits#same] New and taken addresses look the same
- **GIVEN** a production server, an account for `ana@example.com` and none for `bo@example.com`
- **WHEN** someone signs up with each address and clicks "Send it again" 3 times, all within an hour and each
  request from a different IP address
- **THEN** for both, the first two clicks read "Sent" and the third shows "Too many attempts. Try again later."

### Requirement: [account.limits-total] Limits on guessing and on the daily total
In production the server SHALL refuse more than 5 sign-ins from one IP address in a minute, and more than 5
requests in 15 minutes for each of sign-up, confirmation and reset, with "Too many attempts. Try again later." It sends at most 80
confirmation and "You already have an account" emails together in 24 hours, and logs a warning for each one it
doesn't send. Reset emails don't count.

#### Scenario: [account.limits-total#sign-in] Guessing a password
- **GIVEN** a production server
- **WHEN** one IP address sends 5 wrong passwords and then the right one within a minute, and another IP
  address sends the right one
- **THEN** the sixth attempt shows "Too many attempts. Try again later.", and the other address is signed in

#### Scenario: [account.limits-total#sign-up] Many sign-ups from one place
- **GIVEN** a production server
- **WHEN** one IP address signs up with 6 different addresses in a minute
- **THEN** the sixth shows "Too many attempts. Try again later.", and 5 emails were sent

#### Scenario: [account.limits-total#budget] The daily total
- **GIVEN** a production server that sent 80 confirmation emails in the last hour
- **WHEN** a new address signs up from a new IP address, and an existing account asks for a reset
- **THEN** the sign-up shows "Check your email" but sends no email and logs a warning, and the reset email is
  sent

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
