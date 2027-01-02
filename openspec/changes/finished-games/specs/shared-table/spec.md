# Spec Delta

## MODIFIED Requirements

### Requirement: [online.menu] The Game menu at a shared table
At a shared table the "Game" menu SHALL have no "New game" or "Load game…", Ctrl+O (Cmd+O) changes nothing, and "Game
page" comes before "Home" and opens `/games/<id>`. `result.menu` adds items for finishing the game. "Save game"
downloads a copy (`file.save`), which `/play` can load. Leaving the table asks nothing.

#### Scenario: [online.menu#items] Its items
- **GIVEN** `Ana` at the table of a Generic game that nobody else has joined
- **WHEN** the "Game" menu is opened
- **THEN** it reads "Save game", "Players…", "Table", "Units", "Theme", "Game page" and "Home"

#### Scenario: [online.menu#copy] A copy to play alone
- **GIVEN** a shared table with two moves, one of them undone
- **WHEN** "Save game" is chosen, and the file is loaded at `/play`
- **THEN** `/play` shows the same state, with one step to undo and one to redo
