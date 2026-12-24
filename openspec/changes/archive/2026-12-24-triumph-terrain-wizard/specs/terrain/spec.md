## ADDED Requirements

### Requirement: [terrain.set] Replacing the terrain
The `terrain.set` command `{ pieces }` SHALL replace the whole `terrain` list with `pieces`, a list
of terrain pieces (`terrain.piece`), which may be empty, and change nothing else. It fails, changing
nothing, with `duplicate-id` when two pieces have the same ID or anything other than terrain has a
piece's ID, and with `off-table` when a piece's position is off the table (`terrain.on-table`).

#### Scenario: [terrain.set#replace] New terrain for old
- **GIVEN** a game whose `terrain` holds `A` and `B`, with one unit
- **WHEN** `terrain.set` with the pieces `C` and `D` is applied, and then with no pieces
- **THEN** `terrain` holds `C` then `D` after the first and is empty after the second, and the unit is
  unchanged
- **AND** two undos bring back `A` and `B`

#### Scenario: [terrain.set#errors] Pieces that can't be set
- **GIVEN** a new Triumph! game with one stand `S`
- **WHEN** `terrain.set` is applied with two pieces of the same ID, with a piece that has `S`'s ID,
  and with a piece at (481, 0)
- **THEN** it fails with `duplicate-id`, `duplicate-id` and `off-table`, and the game is unchanged
