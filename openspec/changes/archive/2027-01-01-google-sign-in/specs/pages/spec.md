## ADDED Requirements

### Requirement: [page.privacy-google] What the privacy page says about Google
`/privacy` SHALL also say that using Google sign-in tells Google that the player uses this app, that the server then
stores the address and Google's ID for the account, and no name, picture or access to anything at Google, and that
disconnecting Google or deleting the account removes that ID. `/sign-in` links to `/privacy` too.

#### Scenario: [page.privacy-google#content] What it says
- **WHEN** `/privacy` is opened from the link on `/sign-in`
- **THEN** it names Google's ID for the account as stored, says that the name and picture aren't, and says that
  disconnecting Google or deleting the account removes the ID

## MODIFIED Requirements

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
