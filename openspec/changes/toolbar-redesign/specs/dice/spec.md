## MODIFIED Requirements

### Requirement: [dice.panel] The dice panel
The toolbar's "Dice" button SHALL be a toggle (`aria-pressed`) that opens and closes a panel
named "Dice", 320 px wide, down the window's right side from the toolbar to the window's
bottom, over the 3D view, which keeps its size. The panel is closed when the app loads. From
top to bottom it holds the roll controls (`dice.controls`), the latest roll (`dice.result`)
and the roll log (`dice.log`). Opening or closing it changes nothing in the game.

#### Scenario: [dice.panel#toggle] Opening and closing the panel
- **GIVEN** the app in a window 1280 × 800 px, with the panel closed
- **WHEN** "Dice" is clicked
- **THEN** "Dice" is pressed, the panel is shown 320 px wide at the window's right edge, from
  y 48 px to 800 px, and the 3D view is still 1280 × 752 px
- **AND** clicking "Dice" again closes the panel, the 3D view is still 1280 × 752 px, and no
  command was applied

### Requirement: [dice.look] Look at dice
The panel's "Look at dice" button SHALL turn the camera to yaw 0° and pitch 20° and frame the
tray in the part of the 3D view the open panels leave uncovered: the tray's centre projects to
that part's centre, at the distance where the whole tray just fits it. It changes nothing in
the game.

#### Scenario: [dice.look#framed] The tray framed
- **GIVEN** a new game in a window 1280 × 800 px (a 3D view 1280 × 752 px) whose camera was
  panned and orbited, with the Dice panel open and the Tokens panel closed
- **WHEN** "Look at dice" is clicked
- **THEN** the camera has yaw 0° and pitch 20°, and the tray's centre (0, -739.5) projects
  within 2 px of (480, 376)
- **AND** all four tray corners project within x 0 to 960 px and y 0 to 752 px, and the
  projected tray spans at least 85% of 960 px across or of 752 px down
- **AND** no command was applied

#### Scenario: [dice.look#both-panels] Framed beside both panels
- **GIVEN** the game of `dice.look#framed` with the Tokens panel open too
- **WHEN** "Look at dice" is clicked
- **THEN** the tray's centre projects within 2 px of (320, 376), and all four tray corners
  project within x 0 to 640 px and y 0 to 752 px

## ADDED Requirements

### Requirement: [dice.panel-dismiss] A press outside the Dice panel closes it
While the Dice panel is open, a press of any mouse button on the 3D view SHALL close it and do
nothing else: nothing is selected, dragged, turned, orbited, panned, measured or drawn. Escape,
while no menu or dialog is open, closes it and does nothing else. Presses on the panel, the
toolbar or the Tokens panel, pointer moves, the wheel and other keys work as usual.

#### Scenario: [dice.panel-dismiss#click] A click on the table only closes the panel
- **GIVEN** a new game in the default view with its unit selected and the Dice panel open
- **WHEN** empty table at (300, 0) is clicked, then clicked again
- **THEN** after the first click the panel is closed, "Dice" is not pressed, and the unit is
  still selected
- **AND** after the second click nothing is selected

#### Scenario: [dice.panel-dismiss#drag] A drag on a stand moves nothing
- **GIVEN** a new game in the default view with the Dice panel open
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (300, 0), and then the right button is dragged 100 px right
- **THEN** after the left drag the panel is closed, the stand is at (0, 0), and no command was
  applied
- **AND** after the right drag the yaw has changed by 30°

#### Scenario: [dice.panel-dismiss#escape] Escape closes only the panel
- **GIVEN** a new game with its unit selected and the Dice panel open
- **WHEN** Escape is pressed, then pressed again
- **THEN** after the first press the panel is closed and the unit is still selected
- **AND** after the second press nothing is selected

#### Scenario: [dice.panel-dismiss#stays] Presses that keep the panel open
- **GIVEN** a new game with the Dice panel open
- **WHEN** "More D6" is clicked, then "Ruler" is clicked, then the wheel scrolls with deltaY
  -100 at the centre of the 3D view
- **THEN** the panel is still open, the D6 count is 2, the Ruler tool is on, and the camera
  distance has shrunk
