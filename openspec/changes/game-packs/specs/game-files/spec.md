# game-files Specification Delta

## MODIFIED Requirements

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
