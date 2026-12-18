## MODIFIED Requirements

### Requirement: [token.panel] The Tokens panel
The toolbar's "Tokens" button SHALL be a toggle (`aria-pressed`) that opens and closes a panel
named "Tokens", 320 px wide, down the window's right side from the toolbar to the window's
bottom, over the 3D view, which keeps its size. It is closed when the app loads. When the Dice
panel (`dice.panel`) is open too, the Tokens panel sits just left of it. Opening or closing it
changes nothing in the game.

#### Scenario: [token.panel#toggle] Opening and closing the panel
- **GIVEN** the app in a window 1280 × 800 px, with both panels closed
- **WHEN** "Tokens" is clicked
- **THEN** "Tokens" is pressed, the panel is 320 px wide at the window's right edge, and the 3D
  view is still 1280 × 752 px
- **AND** after "Dice" is clicked too, the Dice panel is at the window's right edge, the Tokens
  panel's right edge touches the Dice panel's left edge, and the 3D view is still 1280 × 752 px
- **AND** after "Tokens" is clicked again, the Tokens panel is closed, the Dice panel is still
  open, and no command was applied

## ADDED Requirements

### Requirement: [token.panel-close] The Tokens panel stays open until closed
The Tokens panel SHALL have a "Close Tokens" button at its top, which closes it like the
toolbar's "Tokens" button. Presses on the 3D view and Escape do not close it: they work as
usual, so the player can click unit after unit to edit their tokens.

#### Scenario: [token.panel-close#units] Clicking units keeps it open
- **GIVEN** the default view of a game with the one-stand units "Unit 1" (a 25 × 25 mm rect
  stand at (0, 0)) and "Unit 2" (one at (-200, 0)), nothing selected, and the Tokens panel open
- **WHEN** "Unit 1" is clicked, then "Unit 2" is clicked, then Escape is pressed
- **THEN** the panel shows "Unit 1", then "Unit 2", and after Escape nothing is selected and
  the panel is still open
- **AND** after "Close Tokens" is clicked the panel is closed and "Tokens" is not pressed

### Requirement: [token.panel-narrow] One panel at a time in a narrow window
In a window narrower than 960 px, opening the Tokens or the Dice panel SHALL close the other
one if it is open, and if the window narrows below 960 px with both open, the Tokens panel
closes. At 960 px and wider both may be open.

#### Scenario: [token.panel-narrow#swap] Swapping panels at 800 px
- **GIVEN** the app in a window 800 × 800 px with the Tokens panel open
- **WHEN** "Dice" is clicked, then "Tokens" is clicked
- **THEN** after "Dice" the Dice panel is open and the Tokens panel is closed, and after
  "Tokens" the Tokens panel is open and the Dice panel is closed

#### Scenario: [token.panel-narrow#resize] Narrowing with both open
- **GIVEN** the app in a window 960 × 800 px with both panels open
- **WHEN** the window is resized to 959 × 800 px
- **THEN** the Dice panel is open and the Tokens panel is closed
