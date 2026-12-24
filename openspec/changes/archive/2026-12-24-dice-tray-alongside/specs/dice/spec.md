## MODIFIED Requirements

### Requirement: [dice.tray] The dice tray
The 3D view SHALL show a dice tray 200 mm wide and 300 mm deep, its long side along the
table's west edge, centred 130 mm west of that edge at y 0, named `dice-tray`. The latest roll's
dice rest in it as 16 mm cubes named `die:<i>`, `i` from 0: die `i` sits within 2 mm of the centre of cell (`i` mod 5, ⌊`i` / 5⌋), with columns
28 mm apart from x −56 mm and rows 28 mm apart from y +126 mm, going south, from the tray's
centre. A resting die shows its face on top, and no two dice overlap.

#### Scenario: [dice.tray#place] The tray on a new game
- **GIVEN** a new game on the 1829 × 1219 mm table
- **THEN** `dice-tray` is centred at (−1044.5, 0), 200 mm wide and 300 mm deep, and there is no
  `die:` object

#### Scenario: [dice.tray#rest] Dice at rest
- **GIVEN** a new game
- **WHEN** a `dice.roll` of twelve D6s, the twelfth showing 5, is applied and 1200 ms of frames
  pass
- **THEN** there are twelve `die:` objects, `die:11` is centred within 2 mm of (−1072.5, 70),
  and its face 5 points up within 0.1°
- **AND** no two dice's footprints overlap

#### Scenario: [dice.tray#scatter] The Scatter arrow points along its heading
- **GIVEN** a new game
- **WHEN** a `dice.roll` of a Scatter die showing face 2 with heading 1350 is applied and
  1200 ms of frames pass
- **THEN** face 2 points up, and its arrow, seen from above, points at a compass bearing of
  135° within 0.1°

### Requirement: [dice.look] Look at dice
The panel's "Look at dice" button SHALL turn the camera to yaw 0° and pitch 20° and frame the
tray in the part of the 3D view the open panels leave uncovered: the tray's centre projects to
that part's centre, at the distance where the whole tray just fits it. It changes nothing in
the game.

#### Scenario: [dice.look#framed] The tray framed
- **GIVEN** a new game in a window 1280 × 800 px (a 3D view 1280 × 752 px) whose camera was
  panned and orbited, with the Dice panel open and the Tokens panel closed
- **WHEN** "Look at dice" is clicked
- **THEN** the camera has yaw 0° and pitch 20°, and the tray's centre (-1044.5, 0) projects
  within 2 px of (480, 376)
- **AND** all four tray corners project within x 0 to 960 px and y 0 to 752 px, and the
  projected tray spans at least 85% of 960 px across or of 752 px down
- **AND** no command was applied

#### Scenario: [dice.look#both-panels] Framed beside both panels
- **GIVEN** the game of `dice.look#framed` with the Tokens panel open too
- **WHEN** "Look at dice" is clicked
- **THEN** the tray's centre projects within 2 px of (320, 376), and all four tray corners
  project within x 0 to 640 px and y 0 to 752 px
