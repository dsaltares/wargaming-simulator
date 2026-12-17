## MODIFIED Requirements

### Requirement: [unit.label] Hovering a stand shows its unit's name
While the pointer is over a stand and no drag or turn is in progress, a label SHALL show the
name of the stand's unit, with its tokens and wounds (`token.label`), centred over the unit's centre (`state.unit-centre`) on screen. A
skirmish unit out of coherency (`state.coherency`) reads "<name> — out of coherency". The label
is hidden otherwise.

#### Scenario: [unit.label#hover] Name on hover
- **GIVEN** the default view of a new game whose unit is named "Unit 1"
- **WHEN** the pointer moves over the stand, then over empty table
- **THEN** the label reads "Unit 1" while over the stand, and is hidden after

#### Scenario: [unit.label#incoherent] Out of coherency
- **GIVEN** the default view of a game with the out-of-coherency unit of
  `state.coherency#chain`, named "Skinks"
- **WHEN** the pointer moves over its first stand
- **THEN** the label reads "Skinks — out of coherency"

#### Scenario: [unit.label#drag] Hidden while dragging
- **GIVEN** the default view of a new game with the pointer over the stand
- **WHEN** the stand is left-dragged and the button is still held
- **THEN** no label is shown
