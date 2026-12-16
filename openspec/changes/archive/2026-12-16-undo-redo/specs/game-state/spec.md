## MODIFIED Requirements

### Requirement: [state.commands] State changes only through commands
Applying a command SHALL be a pure operation: given a state and a command it returns either a
new state or an error, and it never modifies the state it was given. Within a game there SHALL
be no other way to change the game state, except undo and redo, which only move between states
that commands produced (`history.undo`, `history.redo`). Loading a file or starting a new game
replaces the whole game (`file.load`, `file.new-game`).

#### Scenario: [state.commands#immutable] Previous state is untouched
- **GIVEN** a new game `s0` and a deep copy of it
- **WHEN** a `stand.move` command moving its stand to (300, -200) is applied to `s0`
- **THEN** the result has the stand at (300, -200)
- **AND** `s0` still deep-equals its copy, with the stand at (0, 0)

#### Scenario: [state.commands#deterministic] Same input, same output
- **WHEN** the same command is applied twice to the same state
- **THEN** both results deep-equal each other
