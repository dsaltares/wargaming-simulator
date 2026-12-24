## MODIFIED Requirements

### Requirement: [battle.add] Adding units from the card
At a camp step the card SHALL have the button "Add camp…", and at `centre`, `army` and `rest` "Add
troops…". Each opens the "Add unit" dialog with Player at the player whose step it is; "Add camp…" also
sets Troop type to the kind of camp their list has (`army.camp-kind`). Every field can still be changed. The step stays the same after "Add".

#### Scenario: [battle.add#buttons] A camp and then troops
- **GIVEN** a Triumph! game at the step `first-camp`, with `advantage` `a`
- **WHEN** "Add camp…" is clicked and then "Add"; and, at the step `army`, "Add troops…" is clicked
- **THEN** the dialog opens with Player "Player 2" and Troop type "Camp", and the camp added belongs to
  "Player 2" while the card still reads "Step 1 of 6"
- **AND** the second time it opens with Player "Player 1" and Troop type "Archers"

#### Scenario: [battle.add#listed] The camp of an imported list
- **GIVEN** a Triumph! game at the step `first-camp`, with `advantage` `b`, whose "Player 1" has a list with
  the card `FC`
- **WHEN** "Add camp…" is clicked
- **THEN** the dialog opens with Player "Player 1" and Troop type "Fortified Camp"
