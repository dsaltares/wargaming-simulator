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
