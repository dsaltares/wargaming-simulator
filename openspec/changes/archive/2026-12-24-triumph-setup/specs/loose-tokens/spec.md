## MODIFIED Requirements

### Requirement: [loose.panel-add] Adding tokens from the Tokens panel
At its foot, the Tokens panel SHALL show an "On the table" heading and a row per loose kind, in
loose catalogue order, with its symbol and an always enabled "Add <name>" button. It applies
one `loose.add` with a new ID at the camera's focus, each axis rounded to whole mm, then
clamped to the whole mm on the table. A new Objective gets the lowest number from 1 to 99 no objective has,
or none; others get none. The new token becomes the only one selected.

#### Scenario: [loose.panel-add#objective] Adding objectives and a blast
- **GIVEN** a new game with the panel open, nothing selected, and the camera's focus at
  (300.4, 199.6)
- **WHEN** "Add Objective" is clicked, then "Add Blast"
- **THEN** two `loose.add` commands are applied: an objective at (300, 200) with number 1 and a
  new 21-character ID, then a blast at (300, 200) with no number
- **AND** the selection is then the blast alone, and after one undo nothing is selected

#### Scenario: [loose.panel-add#next-number] The lowest free number
- **GIVEN** a game with objectives numbered 1 and 3, an unnumbered objective and a marker
  numbered 2, with the panel open
- **WHEN** "Add Objective" is clicked
- **THEN** the new objective has number 2

#### Scenario: [loose.panel-add#off-table] A focus off the table
- **GIVEN** a new game with the panel open and the camera's focus at (-1100, 0)
- **WHEN** "Add Marker" is clicked
- **THEN** the new marker is at (-914, 0)
