# Proposal

## Why

There is no simulator yet, only the factory. A walking skeleton (a 3D table you can look
around and one stand you can drag) puts every layer in place end to end: pure core state, 3D
renderer, app shell, server and Docker image. It also fixes the conventions (stack, package
layout, commands, how rendering is tested) that every later change builds on.

## What Changes

- A web app that opens a fixed 6 × 4 ft table (1828.8 × 1219.2 mm) in 3D, with one 25 × 25 mm
  stand at its centre.
- An RTS-style camera: WASD, arrow keys and screen-edge panning; right-drag to orbit; wheel to
  zoom toward the cursor; Home or a button to reset the view. Pitch, zoom and pan are bounded.
- Dragging the stand with the left mouse button. The stand stays on the table, Escape cancels
  the drag, and the core state changes through one command when the button is released.
- Works in the latest Chrome, Edge, Firefox and Safari on Windows, macOS and Linux, with Windows
  or Mac keyboards and mice: wheels zoom the same, movement keys follow physical position on
  any layout, and Ctrl+left-drag orbits for one-button mice. Development also works on all
  three OSs.
- A pure, serializable game state in millimetres that changes only through commands.
- A toolbar with a Light / Dark / System theme menu. System is the default, and the choice is
  remembered in the browser.
- A server that serves the built app and a health endpoint, packaged as one Docker image.
- The repository scaffold: `core`, `renderer`, `app` and `server` packages, a test setup with
  integration tests in real Chromium, and CI that runs browser tests and builds the image.

**Out of scope:** choosing a table size (no dialog: the table is always 6 × 4 ft), units and
formations, several stands, rotating stands, overlap rules, measuring, undo/redo, the command
log, save and load, game systems and data packs, multiplayer and signalling, touch and trackpad
gestures, and deploying to the homelab.

## Capabilities

### New Capabilities
- `game-state`: the pure game state (table, stands) in millimetres, and the commands that are
  the only way to change it.
- `table-view`: the 3D view of the table and its stands, and moving stands with the pointer.
- `camera`: how the player moves the view around the table.
- `app-shell`: the page around the 3D view: toolbar and theme.
- `server`: serving the app and its API, packaged as a Docker image.

### Modified Capabilities

None.

## Impact

- New workspaces `packages/core`, `packages/renderer`, `packages/app` and `packages/server`.
- New dependencies: Zod (all JSON in and out), React, Three.js, React Three Fiber, Tailwind CSS,
  shadcn/ui, Vite, Hono, and vitest browser mode with Playwright's Chromium.
- `.github/workflows/ci.yml` (protected) installs Chromium for tests and builds and smoke-tests
  the Docker image. A human merges that PR.
- A `Dockerfile` at the repository root. The README gets a "Running it" section.
