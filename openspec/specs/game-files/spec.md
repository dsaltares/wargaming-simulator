# game-files Specification

## Purpose

A game can be kept and picked up again: saved to a file with its whole history, loaded back from one, started anew, and autosaved in the browser so a reload loses nothing. Replacing a game with unsaved changes asks first.

## Requirements

### Requirement: [file.format] A game file holds the whole history
A game file SHALL be JSON text of an object with exactly these fields, in this order:
`format`, the string `"wargaming-game"`; `version`, the integer 1; `initial`, the starting game
state (`state.model`); `commands`, the history's commands in order (`state.command-model`); and
`step`, the current step, an integer from 0 to the number of commands. It is encoded
canonically (`state.canonical`).

#### Scenario: [file.format#example] A saved game as text
- **GIVEN** the new game of `state.model#example`, after a `stand.move` moving
  `V1StGXR8_Z5jdHi6B-myT` to (300, -200) was applied and undone
- **WHEN** the game is saved
- **THEN** the file's text is exactly
  `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]},"commands":[{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}],"step":0}`

#### Scenario: [file.format#step-range] The step can't pass the last command
- **WHEN** the text of `file.format#example` with `"step":2` is decoded as a game file
- **THEN** it fails with the error code `invalid-shape` and the path `step`

### Requirement: [file.menu] The Game menu
The toolbar's "Game" menu SHALL hold the items "New game", "Save game" and "Load game…", in that
order, all enabled at all times, followed by its submenus (`shell.toolbar-menus`). "Save game"
reads the hint "Ctrl+S" and "Load game…" reads "Ctrl+O" (⌘S and ⌘O on macOS).

#### Scenario: [file.menu#items] Menu items
- **GIVEN** the app on Windows
- **WHEN** the "Game" menu is opened, with measure mode on
- **THEN** it shows "New game", "Save game" and "Load game…" in that order, all enabled, and
  then the submenus "Table", "Units" and "Theme"
- **AND** "Save game" reads the hint "Ctrl+S" and "Load game…" reads "Ctrl+O"

### Requirement: [file.save] Saving downloads the game file
"Save game", and Ctrl+S (Cmd+S on macOS), SHALL download the game as a file
(`file.format`) named `wargame-YYYY-MM-DD-HHmm.json`, from the local date and time of the save
on a 24-hour clock with zero padding. Saving changes nothing in the game. The current step
becomes the saved step (`file.unsaved`). The shortcut replaces the browser's own save. It does
nothing during a drag or turn, or while a menu or dialog is open.

#### Scenario: [file.save#name] File name from the local time
- **GIVEN** the local time is 9:05 on 16 December 2026
- **WHEN** "Save game" is chosen in the "Game" menu
- **THEN** one file named `wargame-2026-12-16-0905.json` is downloaded, and the game state and
  history are unchanged

#### Scenario: [file.save#shortcut] Ctrl+S saves
- **GIVEN** the app on Windows with a new game
- **WHEN** Ctrl+S is pressed
- **THEN** one game file is downloaded and the key press's default action is prevented

### Requirement: [file.load] Loading a file replaces the game
"Load game…", and Ctrl+O (Cmd+O on macOS), SHALL open the browser's file picker for `.json`
files. A valid file replaces the game, with its whole history, at its step. That step becomes
the saved step. The camera returns to the initial overview, the selection is cleared and
measure mode turns off. Cancelling the picker changes nothing. The shortcut follows the same
rules as Ctrl+S's.

#### Scenario: [file.load#roundtrip] A saved game loads with its history
- **GIVEN** a new game whose stand `A` was moved by `stand.move` to (100, 0), (200, 0) and
  (300, 0), then undone once and saved, and then "New game" was chosen
- **WHEN** the saved file is loaded
- **THEN** `A` is at (200, 0), the current step is 2 of 3 commands, and "Undo" and "Redo" are
  enabled
- **AND** redo puts `A` at (300, 0), and undoing three times from there puts `A` at (0, 0)

#### Scenario: [file.load#view] Loading resets the view
- **GIVEN** a new game where the camera was panned, the unit of its stand `A` is selected, and
  the ruler shows a measurement
- **WHEN** a valid game file is loaded
- **THEN** the camera has its initial overview values within 0.001, nothing is selected, and
  measure mode is off

#### Scenario: [file.load#cancel] Cancelling the picker
- **GIVEN** a game whose stand `A` was moved once
- **WHEN** "Load game…" is chosen and the file picker is cancelled
- **THEN** the game state, the history and the selection are unchanged

### Requirement: [file.load-errors] A bad file is refused
A file that can't be loaded SHALL leave the game, its history and the view unchanged, and show
one of these messages, where `<name>` is the file's name: not JSON, or not a game file's shape:
`"<name>" isn't a saved game.`; a `format` of `"wargaming-game"` with a `version` other than 1:
`"<name>" was saved by an unsupported version.`; and command k (counting from 1) failing when
replayed from `initial`: `"<name>" is damaged: step <k> can't be applied.`

#### Scenario: [file.load-errors#not-json] Not JSON
- **WHEN** a file named `notes.json` holding the text `hello` is loaded
- **THEN** the message `"notes.json" isn't a saved game.` is shown and the game is unchanged

#### Scenario: [file.load-errors#version] Another version
- **WHEN** a file named `old.json` holding the text of `file.format#example` with `"version":2`
  is loaded
- **THEN** the message `"old.json" was saved by an unsupported version.` is shown and the game
  is unchanged

#### Scenario: [file.load-errors#replay] A command that can't be replayed
- **WHEN** a file named `bad.json` holding the text of `file.format#example` with a second
  command, a `stand.move` of `AAAAAAAAAAAAAAAAAAAAA` to (0, 0), is loaded
- **THEN** the message `"bad.json" is damaged: step 2 can't be applied.` is shown and the game
  is unchanged

### Requirement: [file.new-game] Starting a new game
"New game" SHALL open the "New game" dialog (`pack.new-dialog`), whose "Create" replaces the
game with a new game of the chosen pack (`state.initial`, `pack.new-game`) and an empty history
at step 0, which becomes the saved step. The view resets as when loading (`file.load`). Where
another scenario only says that "New game" is chosen, "Create" is then clicked with "Generic".

#### Scenario: [file.new-game#new] A fresh game
- **GIVEN** a game whose stand `A` was moved twice, then saved, with `A`'s unit selected
- **WHEN** "New game" is chosen in the "Game" menu and "Create" is clicked with "Generic"
- **THEN** the game has one stand at (0, 0) with a new ID, the history holds no commands,
  "Undo" and "Redo" are disabled, and nothing is selected

### Requirement: [file.unsaved] Replacing an unsaved game asks first
The game SHALL be unsaved when its current step is not the saved step, or when the saved step
was dropped by `history.branch`. While unsaved, "New game" and "Load game…" first open a dialog
"Discard unsaved changes?" with the buttons "Discard" and "Cancel". "Discard" goes on with the
action, opening the "New game" dialog or the file picker, and "Cancel" does nothing. For a game
that isn't unsaved, the action goes on at once.

#### Scenario: [file.unsaved#clean] No warning for an untouched game
- **GIVEN** a new game
- **WHEN** "New game" is chosen
- **THEN** the "New game" dialog opens, and "Discard unsaved changes?" does not

#### Scenario: [file.unsaved#changed] Warning after a change
- **GIVEN** a new game whose stand `A` was moved to (100, 0)
- **WHEN** "New game" is chosen and "Cancel" is clicked, then "New game" is chosen and
  "Discard" is clicked
- **THEN** the dialog "Discard unsaved changes?" opens each time
- **AND** after "Cancel" no dialog is open; after "Discard" the "New game" dialog is; and `A` is
  at (100, 0) until its "Create" is clicked, which shows a new game

#### Scenario: [file.unsaved#undo-back] Undo away from the saved step and back
- **GIVEN** a new game whose stand `A` was moved once, then saved
- **WHEN** undo is done, then redo
- **THEN** after the undo the game is unsaved, and after the redo it is not

#### Scenario: [file.unsaved#branch] A new command after undo
- **GIVEN** a new game whose stand `A` was moved once, then saved, then undone
- **WHEN** `A` is moved to (0, 300)
- **THEN** the current step is 1 again, but the game is unsaved

#### Scenario: [file.unsaved#load] Discarding before loading
- **GIVEN** a new game whose stand `A` was moved once
- **WHEN** "Load game…" is chosen and "Discard" is clicked
- **THEN** the file picker opens

### Requirement: [autosave.storage] The autosave has a fixed format
The autosave SHALL be stored in `localStorage` under the key `wargaming.game`, as JSON text of an
object with exactly the fields `file`, the game file (`file.format`), and `saved`, the saved
step, or `null` once `history.branch` has dropped it.

#### Scenario: [autosave.storage#format] Stored text after a change
- **GIVEN** the new game of `state.model#example`, with autosave on
- **WHEN** a `stand.move` moving `V1StGXR8_Z5jdHi6B-myT` to (300, -200) is applied and undone
- **THEN** `localStorage["wargaming.game"]` is exactly `{"file":` followed by the text of
  `file.format#example` and `,"saved":0}`

### Requirement: [autosave.write] Every change is autosaved
After every change to the game, its history or the saved step (a command, undo, redo, a save, a
load or a new game) the autosave SHALL be written (`autosave.storage`) before the next change.
If writing fails, the message `The game couldn't be autosaved: browser storage is full.` SHALL
be shown, at most once per page load, and play goes on.

#### Scenario: [autosave.write#after-command] Written after each command
- **GIVEN** a new game with autosave on
- **WHEN** its stand `A` is moved to (100, 0)
- **THEN** the autosave's `file` holds one command at step 1, and `saved` is 0

#### Scenario: [autosave.write#full] Storage full
- **GIVEN** a new game with autosave on, where every `localStorage` write throws
  `QuotaExceededError`
- **WHEN** `A` is moved twice
- **THEN** the storage-full message is shown exactly once and `A` is at its second target

### Requirement: [autosave.restore] A reload restores the autosaved game
When the app loads, a valid autosave SHALL be restored: the game, its history, its current step
and its saved step, so an unsaved game stays unsaved. With no autosave, a new game starts. An
autosave that `file.load-errors` would refuse starts a new game and shows the message
`The autosaved game couldn't be restored. A new game was started.`

#### Scenario: [autosave.restore#reload] Reload keeps the game
- **GIVEN** the production app, where stand `A` was moved to (100, 0) and (200, 0) and undone
  once
- **WHEN** the page is reloaded
- **THEN** `A` is at (100, 0), "Undo" and "Redo" are enabled, and choosing "New game" opens the
  dialog "Discard unsaved changes?"

#### Scenario: [autosave.restore#missing] No autosave
- **GIVEN** `localStorage` holds no `wargaming.game`
- **WHEN** the app loads
- **THEN** a new game is shown, with no message

#### Scenario: [autosave.restore#invalid] Unreadable autosave
- **GIVEN** `localStorage["wargaming.game"]` is `{"file":1}`
- **WHEN** the app loads
- **THEN** a new game is shown with the message
  `The autosaved game couldn't be restored. A new game was started.`
