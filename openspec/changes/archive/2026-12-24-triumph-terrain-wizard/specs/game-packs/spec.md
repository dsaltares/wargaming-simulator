## ADDED Requirements

### Requirement: [pack.table-menu] The Table menu in Triumph!
In a Triumph! game the "Table" menu SHALL hold "Generate terrain…" (`tgen.open`) and "Terrain card…"
(`card.dialog`) after "Setup…". Both are disabled unless the table is 960 × 640 mm. A Generic game
has neither.

#### Scenario: [pack.table-menu#items] Both games' menus
- **WHEN** the "Table" menu is opened in a new Triumph! game, and in a new Generic game
- **THEN** the first three items are "Setup…", "Generate terrain…" and "Terrain card…" in the first,
  all enabled, and the second has no "Generate terrain…" or "Terrain card…"

#### Scenario: [pack.table-menu#size] Another table size
- **GIVEN** a Triumph! game on a 1200 × 640 mm table
- **WHEN** the "Table" menu is opened
- **THEN** "Generate terrain…" and "Terrain card…" are disabled
