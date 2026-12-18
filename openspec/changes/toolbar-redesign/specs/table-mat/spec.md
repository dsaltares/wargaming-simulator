## MODIFIED Requirements

### Requirement: [mat.menu] The Table menu
The "Table" submenu of the toolbar's "Game" menu SHALL hold a group headed "Mat" with one radio
item per mat (`mat.catalog`), the game's current mat marked. The submenu is enabled at all
times, also in measure mode. Elsewhere, the "Table" menu means this submenu.

#### Scenario: [mat.menu#marked] The current mat is marked
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened and its "Table" submenu is opened
- **THEN** "Grass" is the only marked mat

#### Scenario: [mat.menu#follows-state] The mark follows undo
- **GIVEN** a new game where "Desert" was chosen
- **WHEN** undo is done and the "Table" submenu of the "Game" menu is opened
- **THEN** "Grass" is the only marked mat
