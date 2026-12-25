## MODIFIED Requirements

### Requirement: [token.kinds] The token kinds
The token kinds SHALL be, in this order (the *catalogue order*), with these IDs and names:
`activated` Activated, `pinned` Pinned, `suppressed` Suppressed, `shaken` Shaken, `disordered`
Disordered, `fleeing` Fleeing, `charged` Charged, `engaged` Engaged, `overwatch` Overwatch,
`hidden` Hidden, `fatigue` Fatigue, `objective` Objective, `supported` Supported, `screened`
Screened, `garrisoned` Garrisoned and `moved` Moved. Each has its own colour and SVG symbol: no two
share either.

#### Scenario: [token.kinds#catalogue] The catalogue
- **WHEN** the token kinds are listed
- **THEN** there are 16, in the order and with the IDs and names above
- **AND** their 16 colours are distinct and their 16 symbols are distinct

### Requirement: [token.panel-rows] A row per token kind
The panel SHALL show a row for each token kind the pack offers (`pack.tokens`) or some unit of the
game has, in catalogue order, with its symbol, its name,
the panel unit's count of it (0 without one) and buttons "Remove <name>" and "Add <name>".
"Add" applies `unit.set-token` with the count plus one and "Remove" with the count minus one.
"Remove" is disabled at 0 and "Add" at 99.

#### Scenario: [token.panel-rows#add-remove] Adding and removing a pin
- **GIVEN** a new game with the panel open and the unit selected
- **WHEN** "Add Pinned" is clicked twice, then "Remove Pinned" once
- **THEN** three `unit.set-token` commands of `pinned` are applied, with counts 1, 2 and 1 in
  turn, and the Pinned row shows 1
- **AND** "Remove Activated" is disabled

#### Scenario: [token.panel-rows#cap] At 99
- **GIVEN** a game whose only unit has `pinned` 99, selected, with the panel open
- **WHEN** the Pinned row is read
- **THEN** it shows 99, "Add Pinned" is disabled and "Remove Pinned" is enabled

### Requirement: [token.panel-wounds] Wound rows per stand
Below the token rows, for the panel's unit, when the pack has wounds or a stand of the unit does, the
panel SHALL show a "Wounds" heading and one row
per stand, in the unit's `standIds` order, labelled "Stand 1", "Stand 2" and so on, with the
stand's wounds and buttons "Remove wound from Stand <n>" and "Add wound to Stand <n>", which
apply `stand.set-wounds` with one less or one more. "Remove" is disabled at 0 and "Add" at 99.

#### Scenario: [token.panel-wounds#add] Wounding the second stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected, with the panel open
- **WHEN** "Add wound to Stand 2" is clicked twice
- **THEN** two `stand.set-wounds` commands of `S2` are applied, with 1 and then 2
- **AND** the panel has 7 wound rows, Stand 2's shows 2 and the others 0

## RENAMED Requirements

- FROM: `### Requirement: [token.kinds] Twelve token kinds`
- TO: `### Requirement: [token.kinds] The token kinds`
