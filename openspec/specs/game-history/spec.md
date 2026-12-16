# game-history Specification

## Purpose

Every change to the game is a step in a history from its starting state, so the player can undo and redo any step, from the toolbar or the keyboard, and a new change after an undo branches the history.

## Requirements

### Requirement: [history.record] Every applied command is a step in the history
The game store SHALL keep the game's starting state, the list of commands applied since then,
and the current step: how many of those commands make up the shown state (0 at the start). Each
successfully applied command is appended as a new step. A command that fails is not recorded.
The history has no length limit.

#### Scenario: [history.record#steps] Two moves make two steps
- **GIVEN** a new game whose stand `A` is at (0, 0)
- **WHEN** `stand.move` commands moving `A` to (100, 0) and then to (200, 0) are applied
- **THEN** the history holds those two commands in that order, the current step is 2, and `A`
  is at (200, 0)

#### Scenario: [history.record#failed] A failed command is not a step
- **GIVEN** a new game
- **WHEN** a `stand.move` naming the unknown stand `AAAAAAAAAAAAAAAAAAAAA` is dispatched and
  fails with `unknown-stand`
- **THEN** the history holds no commands and the current step is 0

#### Scenario: [history.record#unlimited] A long history is kept whole
- **GIVEN** a new game whose stand `A` faces 0
- **WHEN** 1,000 `stand.rotate` commands are applied, the k-th turning `A` to facing k
- **THEN** the history holds 1,000 commands, the current step is 1,000, and undoing 1,000 times
  leaves `A` facing 0 at step 0

### Requirement: [history.undo] Undo steps back one command
Undo SHALL show the state from before the current step's command and lower the current step by
one. The command stays in the history so it can be redone. Undo applies no command. At step 0,
undo does nothing.

#### Scenario: [history.undo#one] Undoing the last move
- **GIVEN** the game after `history.record#steps`
- **WHEN** undo is done once
- **THEN** `A` is at (100, 0), the current step is 1, and the history still holds both commands

#### Scenario: [history.undo#to-start] Undoing back to the start
- **GIVEN** the game after `history.record#steps`
- **WHEN** undo is done twice
- **THEN** the current step is 0 and the game state encodes to exactly the same text as the
  starting state

#### Scenario: [history.undo#at-start] Nothing to undo
- **GIVEN** a new game
- **WHEN** undo is done
- **THEN** the game state and the history are unchanged and store subscribers are not notified

### Requirement: [history.redo] Redo steps forward one command
Redo SHALL show the state after the command following the current step and raise the current
step by one. Redo applies no command. At the last step, redo does nothing.

#### Scenario: [history.redo#forward] Redoing both moves
- **GIVEN** the game after `history.record#steps`, undone twice
- **WHEN** redo is done once, then once more
- **THEN** `A` is at (100, 0) at step 1, then at (200, 0) at step 2

#### Scenario: [history.redo#at-end] Nothing to redo
- **GIVEN** the game after `history.record#steps`
- **WHEN** redo is done
- **THEN** the game state and the history are unchanged and store subscribers are not notified

### Requirement: [history.branch] A new command after undo drops the redo steps
Applying a command when the current step is below the history's length SHALL drop every command
after the current step, then append the new one. A command that fails drops nothing.

#### Scenario: [history.branch#drop] Moving after an undo
- **GIVEN** the game after `history.record#steps`, undone once
- **WHEN** a `stand.move` moving `A` to (0, 300) is applied
- **THEN** the history holds the move to (100, 0) and the move to (0, 300), the current step is
  2, and redo does nothing

#### Scenario: [history.branch#failed-keeps] A failed command keeps the redo steps
- **GIVEN** the game after `history.record#steps`, undone once
- **WHEN** a `stand.move` naming the unknown stand `AAAAAAAAAAAAAAAAAAAAA` fails
- **THEN** the history still holds both moves at step 1, and redo moves `A` to (200, 0)

### Requirement: [history.controls] The Undo and Redo buttons
The toolbar's "Undo" button SHALL undo, and its "Redo" button SHALL redo. "Undo" is enabled only
when the current step is above 0, "Redo" only when it is below the history's length, and both
are disabled while measure mode is on.

#### Scenario: [history.controls#enabled] Buttons follow the history
- **GIVEN** a new game in the default view, whose stand `A` is at (0, 0)
- **WHEN** the toolbar is shown, then `A` is left-dragged from its centre to the screen point
  over table point (300, 0), then "Undo" is clicked
- **THEN** at first "Undo" and "Redo" are both disabled
- **AND** after the drag "Undo" is enabled and "Redo" is disabled
- **AND** after the click `A` is at (0, 0), "Undo" is disabled and "Redo" is enabled

#### Scenario: [history.controls#measure] Paused in measure mode
- **GIVEN** a new game after one applied `stand.move`
- **WHEN** "Ruler" is clicked
- **THEN** "Undo" and "Redo" are disabled
- **AND** after "Ruler" is clicked again, "Undo" is enabled

### Requirement: [history.keys] Keyboard shortcuts undo and redo
On Windows and Linux, Ctrl+Z SHALL undo, and Ctrl+Shift+Z or Ctrl+Y SHALL redo. On macOS, Cmd+Z
SHALL undo and Cmd+Shift+Z SHALL redo. Letters match whatever the keyboard layout types,
upper or lower case. The shortcuts do nothing while measure mode is on, during a drag or turn,
or while a menu or dialog is open or a form control has focus.

#### Scenario: [history.keys#windows] Shortcuts on Windows
- **GIVEN** the app on Windows, after `A` of a new game was moved twice by `stand.move`
- **WHEN** Ctrl+Z is pressed, then Ctrl+Y, then Ctrl+Z, then Ctrl+Shift+Z
- **THEN** the current step is 1, 2, 1 and 2 after each press in turn

#### Scenario: [history.keys#mac] Shortcuts on macOS
- **GIVEN** the app on macOS, after `A` of a new game was moved twice by `stand.move`
- **WHEN** Ctrl+Z is pressed, then Cmd+Z, then Cmd+Shift+Z
- **THEN** the current step is 2, 1 and 2 after each press in turn

#### Scenario: [history.keys#paused] Shortcuts paused
- **GIVEN** the app on Windows, after one applied `stand.move` of a new game
- **WHEN** Ctrl+Z is pressed with measure mode on, then in the "Rename" dialog's Name field,
  then while `A` is being left-dragged
- **THEN** the current step stays 1 after each press

### Requirement: [history.view] Undo and redo change only the game
Undo and redo SHALL keep the selected units or stands that still exist and drop the rest from
the selection. They never move the camera.

#### Scenario: [history.view#selection] An undone unit leaves the selection
- **GIVEN** a new game where "Add unit" added a unit `U2`, now the only selected unit, and the
  camera was panned since
- **WHEN** undo is done, then redo
- **THEN** after the undo `U2` no longer exists and nothing is selected
- **AND** after the redo `U2` exists again, nothing is selected, and the camera's focus,
  distance, yaw and pitch are the same as before the undo
