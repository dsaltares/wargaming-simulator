## MODIFIED Requirements

### Requirement: [player.add-field] The Player field of "Add unit"
The Player field of the "Add unit" dialog SHALL list the game's players by name, in order. It starts at
the player whose deployment step it is (`battle.card`), if any. Otherwise it starts at the player chosen
when "Add" was last clicked in this game, or at the first player when that was never clicked or the game
no longer has that player. A game that is created, loaded or restored from the autosave starts anew. The
units "Add" adds, camps included, belong to the chosen player.

#### Scenario: [player.add-field#remember] The last choice stays
- **GIVEN** a new Generic game with the "Add unit" dialog open
- **WHEN** Player is set to "Player 2" and "Add" is clicked, and the dialog is opened again
- **THEN** Player offered "Player 1" and "Player 2", in that order, and read "Player 1" at first
- **AND** the added unit belongs to "Player 2", and Player now reads "Player 2"
- **AND** after a new Triumph! game is created and the dialog is opened, it reads "Player 1"

#### Scenario: [player.add-field#cancel] Cancel isn't a choice
- **GIVEN** a new Generic game with the "Add unit" dialog open
- **WHEN** Player is set to "Player 2", "Cancel" is clicked and the dialog is opened again
- **THEN** Player reads "Player 1"

#### Scenario: [player.add-field#triumph] Troops and a camp
- **GIVEN** a new Triumph! game
- **WHEN** 3 stands of "Spear" are added for "Player 2", and then a "Camp" with Player left as it is
- **THEN** all four units belong to "Player 2"

#### Scenario: [player.add-field#deployment] A deployment step decides first
- **GIVEN** a Triumph! game at the deployment step `army` of "Player 2", in which "Player 1" was chosen
  when "Add" was last clicked
- **WHEN** "Add unit" is chosen in the "Add" menu; and, after "Cancel" and going to the step
  `first-turn`, is chosen again
- **THEN** Player reads "Player 2", and then "Player 1"
