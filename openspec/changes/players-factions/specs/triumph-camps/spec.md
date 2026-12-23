## MODIFIED Requirements

### Requirement: [camp.preview] The dialog shows the camp's art
While a camp is chosen in Troop type, the "Add unit" dialog's preview (`troop.preview`) SHALL show
that kind's art (`camp.art-files`), on the chosen player's colour, with the kind's name as its
text alternative.

#### Scenario: [camp.preview#follows] From a troop to a camp and back
- **GIVEN** the "Add unit" dialog open on a new Triumph! game with "First stand is the general"
  checked
- **WHEN** Troop type is set to "Pack Trains (camels)", and then to "Knights"
- **THEN** the image's text alternative reads "Pack Trains (camels)", then "Knights, general", and
  the image is that art each time
