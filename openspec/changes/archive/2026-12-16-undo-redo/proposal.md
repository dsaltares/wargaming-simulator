# Proposal

## Why

The solo sandbox can't be played without undo or saving. A slip of the mouse can't be taken
back, a reload loses the whole game, and a game can't be kept or shared. Every change is
already a command, so a log of commands can give undo, redo, saving and loading in one go.
Online play, replays and battle reports will later build on the same log.

## What Changes

- **History.** The game store keeps every applied command in a history, from the game's
  starting state. Undo steps back one command, and redo steps forward again. A new command
  after an undo drops the steps that could be redone. The history is unlimited.
- **Undo and Redo controls.** "Undo" and "Redo" buttons sit in the toolbar, just left of
  "Reset view". Ctrl+Z / Cmd+Z undoes. Ctrl+Shift+Z / Cmd+Shift+Z redoes, and so does Ctrl+Y on
  Windows and Linux. They are paused in measure mode and during drags and turns, like Delete.
  The selection keeps what still exists, and the camera doesn't move.
- **A "Game" menu** at the toolbar's far left holds "New game", "Save game" and
  "Load game…". Ctrl/Cmd+S saves and Ctrl/Cmd+O loads, in place of the browser's own actions.
- **Game files.** Saving downloads `wargame-YYYY-MM-DD-HHmm.json`, which holds the starting
  state, every command (including the redo steps) and the current step. Loading checks the file
  and replays it. Undo and redo then work across the whole loaded history. A bad file is
  refused with a message, and the current game is left unchanged.
- **Unsaved changes.** "New game" and "Load game…" ask "Discard unsaved changes?" when the
  game has moved away from the step it was last saved at, loaded at or started at.
- **Autosave.** After every change, the game and its history are kept in this browser
  (`localStorage["wargaming.game"]`), with the step last saved to a file. A reload restores
  them, unsaved status included. A missing autosave starts a new game. An unreadable one
  starts a new game and says so.
- Loading a game or starting a new one resets the view to the overview and clears the
  selection and any measurement.

## Out of scope

- Undo in online play, where undo needs the other player's agreement. That comes with online
  play.
- Merging commands into one undo step: each Q/E press or drag is its own step.
- Undoing "New game" or "Load game…".
- Migrating files from other format versions. Only version 1 exists, and any other version is
  refused.
- Saving to a chosen folder through the File System Access API, cloud saves, and a list of
  saved games.
- Undo for view state: camera, selection, measurements, theme and units.
- A history panel, and replaying a game step by step.

## Capabilities

### New Capabilities

- `game-history`: the command history, undo, redo and their controls.
- `game-files`: the game file format, saving, loading, new game, the unsaved-changes warning
  and autosave.

### Modified Capabilities

- `game-state`: `state.commands` allows undo and redo to move between states that commands
  produced, and loading or a new game to replace the whole game.
- `app-shell`: the toolbar gains the "Game" menu at its far left and "Undo" and "Redo" before
  "Reset view".

## Impact

- `packages/core`: a new `history.ts` (the history and its pure operations), a new
  `game-file.ts` (the file and autosave schemas, and replay), and `game-store.ts` (undo, redo,
  loading a history).
- `packages/app`: the app store and test bridge, a new history keys edge, the Game menu, the
  discard dialog, file download and pick, autosave wiring in `main.tsx`, and the toolbar.
- Existing tests that read the toolbar's button order (`shell.toolbar#measure-controls`).
- `docs/roadmap.md`: "Undo, redo, save and load" moves to Now, and "Regiment composition" to Done.
