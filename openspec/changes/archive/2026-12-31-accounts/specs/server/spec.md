## ADDED Requirements

### Requirement: [server.database] One database file
The server SHALL keep its data in the SQLite file named by `DATABASE_URL`, creating the file and its folder if
they are missing. When it is unset, the file is `.data/db.sqlite` in the repository, or `/data/db.sqlite` in the
Docker image.

#### Scenario: [server.database#create] A first start
- **GIVEN** `DATABASE_URL` names a file in a folder that doesn't exist
- **WHEN** the server starts and an account signs up
- **THEN** the file exists and holds the account

#### Scenario: [server.database#kept] A restart keeps the data
- **GIVEN** a server with a confirmed account
- **WHEN** it is stopped with SIGTERM and started again with the same `DATABASE_URL`
- **THEN** the account can sign in

### Requirement: [server.migrate] Migrations are applied at start
Before it listens, the server SHALL apply to its database, in order, each migration that hasn't been applied yet,
and print their names. Data already stored is kept.

#### Scenario: [server.migrate#pending] Only what is missing
- **GIVEN** a database with the first of three migrations applied, and a row stored
- **WHEN** the migrations are applied, and then applied again
- **THEN** the first time applies the second and the third, in that order, the second time applies none, and
  the row is still there

#### Scenario: [server.migrate#before-listening] A new database
- **GIVEN** no database file
- **WHEN** the server starts
- **THEN** its output names the applied migrations before the line saying it listens

### Requirement: [server.migrate-failure] A failed migration stops the server
If a migration fails, the server SHALL undo everything that migration did, print its name and the reason, and exit
with a non-zero status without listening. It does the same, changing nothing, when the database has a migration
that this version of the server doesn't know.

#### Scenario: [server.migrate-failure#undone] Nothing half done
- **GIVEN** a migration that creates a table and then fails
- **WHEN** the migrations are applied
- **THEN** they fail with an error naming that migration, the table doesn't exist, and the migrations before it
  stay applied

#### Scenario: [server.migrate-failure#newer] A database from a newer version
- **GIVEN** a database that records an applied migration `999-future`
- **WHEN** the server starts
- **THEN** it exits with a non-zero status, its error output contains `999-future`, and nothing listens on the
  port

### Requirement: [server.settings] Settings production needs
In production (`NODE_ENV=production`, as in the Docker image) the server SHALL need `BETTER_AUTH_URL`, its public
`http` or `https` address with no path, and `BETTER_AUTH_SECRET`, at least 32 characters. If one is missing or
invalid it exits with a non-zero status and an error naming it, never printing the secret. Elsewhere both are
optional: the address is then `http://localhost:` and the port.

#### Scenario: [server.settings#missing] Missing or invalid
- **WHEN** the production server starts, in turn, without `BETTER_AUTH_URL`, with `BETTER_AUTH_URL=wargames`,
  without `BETTER_AUTH_SECRET`, and with a 31-character `BETTER_AUTH_SECRET`, the other one being valid
- **THEN** each time it exits with a non-zero status, and its error output names that variable and doesn't
  hold the secret

#### Scenario: [server.settings#local] A local run
- **GIVEN** `NODE_ENV`, `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` are unset, and `PORT=9090`
- **WHEN** the server starts and an account signs up
- **THEN** the link in the email starts with `http://localhost:9090/`

### Requirement: [server.origin] Requests from other sites
The server SHALL refuse any request that would change an account or a session when it comes from a page of
another site.

#### Scenario: [server.origin#foreign] Another site's page
- **GIVEN** a signed-in browser
- **WHEN** a request to sign out, to change the username and to delete the account is sent with that
  browser's cookie and the header `Origin: https://evil.test`
- **THEN** each gets status 403, and the player is still signed in with the same username
