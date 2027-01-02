# server Specification

## Purpose

The server delivers the built app to browsers and hosts the app's HTTP API. It runs as a
single process, the same process the Docker image runs, so that what is tested locally is what
gets deployed.

## Requirements

### Requirement: [server.static] The server serves the built app
The server SHALL serve the built app's files. Any GET request for a path outside `/api/`
without a file extension that matches no file SHALL receive the app's `index.html`, so deep
links open the app; a missing path with a file extension SHALL get 404.

#### Scenario: [server.static#root] Root serves the app
- **GIVEN** the server running on the built app
- **WHEN** a client requests `GET /`
- **THEN** the response is 200 with content type `text/html` and the app's `index.html` body

#### Scenario: [server.static#deep-link] Deep link falls back to the app
- **WHEN** a client requests `GET /games/abc`
- **THEN** the response is 200 with the app's `index.html` body

#### Scenario: [server.static#missing-asset] Missing file is 404
- **WHEN** a client requests `GET /assets/missing.js`
- **THEN** the response is 404

#### Scenario: [server.static#caching] Hashed assets are cached, index is not
- **WHEN** a client requests the app's `index.html` and one of its hashed files under `/assets/`
- **THEN** `index.html` has `Cache-Control: no-cache`
- **AND** the hashed file has `Cache-Control: public, max-age=31536000, immutable`

### Requirement: [server.health] The server reports its health
`GET /api/health` SHALL respond 200 with the JSON body `{"status":"ok"}`. Any other path under
`/api/` that matches no route SHALL respond 404 with the JSON body `{"error":"not-found"}`.

#### Scenario: [server.health#ok] Health check
- **WHEN** a client requests `GET /api/health`
- **THEN** the response is 200, content type `application/json`, body `{"status":"ok"}`

#### Scenario: [server.health#unknown-api] Unknown API route
- **WHEN** a client requests `GET /api/nope`
- **THEN** the response is 404, content type `application/json`, body `{"error":"not-found"}`

### Requirement: [server.port] The port comes from the environment
The server SHALL listen on the TCP port in the `PORT` environment variable, or on 8080 when
`PORT` is unset. It SHALL exit with a non-zero status and an error message naming `PORT` when
the value is not an integer from 1 to 65535.

#### Scenario: [server.port#default] Default port
- **GIVEN** `PORT` is unset
- **WHEN** the server starts
- **THEN** `GET http://localhost:8080/api/health` responds 200

#### Scenario: [server.port#env] Port from the environment
- **GIVEN** `PORT=9090`
- **WHEN** the server starts
- **THEN** `GET http://localhost:9090/api/health` responds 200

#### Scenario: [server.port#invalid] Invalid port
- **GIVEN** `PORT=abc`
- **WHEN** the server starts
- **THEN** it exits with a non-zero status and its error output contains `PORT`

### Requirement: [server.e2e] The production server runs the whole app
The app served by the production server SHALL work end to end in a real browser: it shows the
table and a stand can be dragged across it.

#### Scenario: [server.e2e#drag] Drag a stand through the production server
- **GIVEN** the app built for production and served by the server on a free port
- **WHEN** a Chromium browser opens it at 1280 × 800 px and left-drags the stand from its centre
  to the screen point over table point (300, 0)
- **THEN** the page shows the 3D view with no console errors
- **AND** the app's game state has the stand centred at (300, 0) within 2 mm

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

### Requirement: [server.google] Settings for Google sign-in
With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` both set, the server SHALL offer Google sign-in. Otherwise it starts
as usual, refuses Google sign-ins, and no page shows "Continue with Google" or "Connect Google". With only one of them
set, it prints a warning at start that names the missing one and never holds the secret. The pages also hide
the buttons when the server doesn't say whether it offers Google sign-in.

#### Scenario: [server.google#unset] Without the settings
- **GIVEN** a server with neither set
- **WHEN** `/sign-in`, `/sign-up` and a player's `/account` are opened
- **THEN** none has a Google button, signing in with a password works, and the server's output has no warning about
  Google

#### Scenario: [server.google#half] Only one of them
- **WHEN** the production server starts with only `GOOGLE_CLIENT_SECRET=secret1` set
- **THEN** it starts, its output has a warning that names `GOOGLE_CLIENT_ID` and doesn't hold `secret1`, and `/sign-in` has
  no Google button

#### Scenario: [server.google#address] Where Google sends players back
- **GIVEN** both are set, and the server's public address is `https://wargames.example`
- **WHEN** a Google sign-in starts
- **THEN** the address it opens at Google holds the client ID and the redirect address
  `https://wargames.example/api/auth/callback/google`, and not the secret
