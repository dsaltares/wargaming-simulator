# dice Specification

## Purpose

Dice let the player roll the D6, D3, Artillery and Scatter dice from a panel, with a target
and rerolls, and see them land in a tray beside the table. The result is drawn first and the
dice are animated onto it, so a roll is an ordinary command in the game's history: undo, redo,
saving, loading and replays all show exactly the same result.

## Requirements

### Requirement: [dice.kinds] Four six-sided dice
The dice SHALL be the D6, D3, Artillery and Scatter dice, written `d6`, `d3`, `artillery` and
`scatter`. Each is a cube with faces 1–6, opposite faces summing to 7. Face labels, for faces 1
to 6: D6 `1` to `6`; D3 `1`, `1`, `2`, `2`, `3`, `3`; Artillery `2`, `4`, `6`, `8`, `10`,
`Misfire`; Scatter `Hit!`, `Arrow`, `Arrow`, `Arrow`, `Arrow`, `Hit!`. A D6's value is its
face, and a D3's is its label as a number.

#### Scenario: [dice.kinds#labels] Labels of faces 5 and 6
- **WHEN** faces 5 and 6 of each die are labelled
- **THEN** face 5 reads `5` (D6), `3` (D3), `10` (Artillery) and `Arrow` (Scatter)
- **AND** face 6 reads `6` (D6), `3` (D3), `Misfire` (Artillery) and `Hit!` (Scatter)

### Requirement: [dice.roll-shape] A roll has a fixed shape
A roll SHALL be an object with exactly `dice`, `target` and `reroll`, in that order. `dice` is 1
to 50 dice, each `{ kind, face }` with `face` 1–6. A Scatter die also has `heading`, the way
its arrow points on the table in tenths of a degree, 0–3599 (0 north, 900 east), and no other
die has one. `target` is 2–6 or `null`. `reroll` is `null` or `{ which, indices }`: `which` is
`"failed"` or `"successes"`, and `indices` are the rerolled dice's positions, ascending.

#### Scenario: [dice.roll-shape#example] A roll as JSON
- **WHEN** a roll of a D6 showing 4 and a Scatter die showing face 2 with heading 1350, with
  target 4 and no reroll, is encoded as JSON
- **THEN** the text is exactly
  `{"dice":[{"kind":"d6","face":4},{"kind":"scatter","face":2,"heading":1350}],"target":4,"reroll":null}`

#### Scenario: [dice.roll-shape#heading] Only Scatter dice have a heading
- **WHEN** a game state whose `rolls` is that example roll with `"heading":10` added to the D6
  is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `rolls.0.dice.0.heading`
- **AND** with the Scatter die's `heading` removed instead, it fails with the path
  `rolls.0.dice.1.heading`

#### Scenario: [dice.roll-shape#limits] Faces and counts
- **WHEN** a game state whose only roll has 51 D6s showing 1 is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `rolls.0.dice`
- **AND** a game state whose only roll is one D6 showing 7 fails with the path
  `rolls.0.dice.0.face`

### Requirement: [dice.state] Rolls live in the game state
The game state's `rolls` field SHALL list the game's rolls, oldest first (`state.model`). A
new game has none. Text decoded as a game state without a `rolls` field reads as having an
empty list, so games and autosaves saved before dice still load. Encoding always writes
`rolls`.

#### Scenario: [dice.state#new] A new game has no rolls
- **WHEN** a new game is created
- **THEN** its `rolls` is an empty list

#### Scenario: [dice.state#legacy] A state saved before dice
- **WHEN** the text of `state.model#example` without `,"rolls":[]` is decoded as a game state
  and encoded again
- **THEN** it decodes successfully, and the encoded text is exactly that of
  `state.model#example`

#### Scenario: [dice.state#legacy-file] A file saved before dice
- **WHEN** the text of `file.format#example` without `,"rolls":[]` is loaded as a game file
- **THEN** it loads at step 0 of 1 command, and the game has no rolls

### Requirement: [dice.commands] The dice commands
The dice commands and their `args` SHALL be exactly: `dice.roll` `{ dice, target, seed }`, with
`dice` and `target` as in a roll (`dice.roll-shape`); and `dice.reroll` `{ which, faces, seed }`,
with `which` `"failed"` or `"successes"` and `faces` the new faces, 1–6, of the rerolled dice in
ascending position. `seed` is an integer 0–4294967295 that only shapes the tumble
(`dice.tumble`).

#### Scenario: [dice.commands#json] The dice commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"dice.roll","args":{"dice":[{"kind":"d6","face":4},{"kind":"scatter","face":2,"heading":1350}],"target":4,"seed":7}}`
  - `{"type":"dice.reroll","args":{"which":"failed","faces":[6,1],"seed":12}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [dice.commands#seed-range] The seed is a 32-bit unsigned integer
- **WHEN** the `dice.roll` text of `dice.commands#json` with `"seed":4294967296` is decoded as a
  command
- **THEN** it fails with the error code `invalid-shape` and the path `args.seed`

### Requirement: [dice.roll] Rolling adds a roll
Applying `dice.roll` SHALL append `{ dice, target, reroll: null }`, from its args, to `rolls`
and change nothing else. A roll may mix kinds. Its `seed` is not kept in the game state.

#### Scenario: [dice.roll#append] A first roll
- **GIVEN** a new game
- **WHEN** a `dice.roll` with a D6 showing 3, a D6 showing 5 and an Artillery die showing 6,
  target `null` and seed 1 is applied
- **THEN** `rolls` holds exactly one roll, encoded as
  `{"dice":[{"kind":"d6","face":3},{"kind":"d6","face":5},{"kind":"artillery","face":6}],"target":null,"reroll":null}`
- **AND** the table, stands and units are unchanged

#### Scenario: [dice.roll#order] Rolls are kept oldest first
- **GIVEN** a new game
- **WHEN** a `dice.roll` of one D6 showing 2 is applied, then one of one D6 showing 6
- **THEN** `rolls` holds two rolls, the first showing 2 and the second 6

### Requirement: [dice.reroll] Rerolling the latest roll's failed or successful D6s
Applying `dice.reroll` SHALL pick the latest roll's D6s whose face is below its target
(`failed`) or at least its target (`successes`), and append a copy of that roll with their
faces replaced by `faces`, in order, and `reroll` set to `{ which, indices }`. It fails, and
changes nothing, with `no-roll` when there are no rolls, `no-target` when the target is `null`,
`nothing-to-reroll` when no D6 is picked, and `reroll-mismatch` when `faces` is another length.

#### Scenario: [dice.reroll#failed] Rerolling failures
- **GIVEN** a game whose latest roll is D6s showing 1, 4, 2 and 6 and an Artillery die showing
  3, with target 4
- **WHEN** a `dice.reroll` of `failed` with faces 5 and 3 is applied
- **THEN** a new latest roll is appended: D6s showing 5, 4, 3 and 6 and the Artillery die
  showing 3, target 4, and `reroll` `{ which: "failed", indices: [0, 2] }`
- **AND** the roll before it is unchanged

#### Scenario: [dice.reroll#successes] Rerolling successes
- **GIVEN** the game of `dice.reroll#failed` before the reroll
- **WHEN** a `dice.reroll` of `successes` with faces 1 and 2 is applied
- **THEN** the new latest roll's D6s show 1, 1, 2 and 2, and its `reroll` is
  `{ which: "successes", indices: [1, 3] }`

#### Scenario: [dice.reroll#no-roll] Nothing rolled yet
- **GIVEN** a new game
- **WHEN** a `dice.reroll` of `failed` with faces 5 is applied
- **THEN** it returns the error code `no-roll` and `rolls` is still empty

#### Scenario: [dice.reroll#no-target] A roll without a target
- **GIVEN** a game whose latest roll is D6s showing 1 and 2, with target `null`
- **WHEN** a `dice.reroll` of `failed` with faces 5 and 6 is applied
- **THEN** it returns the error code `no-target` and `rolls` is unchanged

#### Scenario: [dice.reroll#nothing] No die to reroll
- **GIVEN** a game whose latest roll is D6s showing 4 and 5, with target 4
- **WHEN** a `dice.reroll` of `failed` with no faces is applied
- **THEN** it returns the error code `nothing-to-reroll` and `rolls` is unchanged

#### Scenario: [dice.reroll#mismatch] Too few faces
- **GIVEN** the game of `dice.reroll#failed` before the reroll
- **WHEN** a `dice.reroll` of `failed` with the single face 5 is applied
- **THEN** it returns the error code `reroll-mismatch` and `rolls` is unchanged

#### Scenario: [dice.reroll#d3-kept] D3s are never rerolled
- **GIVEN** a game whose latest roll is a D6 showing 1 and a D3 showing face 1, with target 3
- **WHEN** a `dice.reroll` of `failed` with the face 6 is applied
- **THEN** the new latest roll is the D6 showing 6 and the D3 showing face 1, with `reroll`
  `{ which: "failed", indices: [0] }`

### Requirement: [dice.draw] Results are drawn fairly
Results SHALL be drawn from a cryptographic random source, the browser's or, at a shared table,
the server's (`online.draw`), as unsigned 32-bit integers `u`: for each die in order, a face, then a heading for a Scatter die; then the seed. A
face is 1 + (`u` mod 6), drawing again while `u` ≥ 4294967292. A heading is `u` mod 3600,
drawing again while `u` ≥ 4294965600. The seed is `u`. So every face and every heading is
equally likely. A reroll draws faces only for the dice it picks.

#### Scenario: [dice.draw#order] Draw order and redraws
- **GIVEN** a random source that returns 4294967295, 9, 3601, 4294967000, 42 and 77, in that
  order
- **WHEN** a roll of one D6 and one Scatter die is drawn
- **THEN** the `dice.roll` args hold a D6 showing 4, a Scatter die showing face 2 with heading
  42, and seed 77

#### Scenario: [dice.draw#reroll] A reroll draws for the picked dice only
- **GIVEN** the game of `dice.reroll#failed` before the reroll, and a random source that
  returns 0, 11 and 5, in that order
- **WHEN** a reroll of the failed dice is drawn
- **THEN** the `dice.reroll` args are `which` `failed`, faces 1 and 6, and seed 5

### Requirement: [dice.summary] A roll reads as one line
A roll's summary SHALL join these parts with ` · `, leaving out any that don't apply: the count
of each kind, as `10 D6, 2 D3, 1 Artillery, 1 Scatter`, in that order; with a target and a D6,
`4+: 6 successes` (`1 success` for one), counting D6s at or above the target; with a D6 or D3,
`total N`, their values added up; `Artillery L` per Artillery die; and `Scatter 135°` or
`Scatter Hit! 135°` per Scatter die, its heading in whole degrees (`Math.round`, 360° as 0°).

#### Scenario: [dice.summary#pool] A pool against a target
- **WHEN** the summary of a roll of ten D6s showing 1, 2, 3, 4, 5, 6, 6, 4, 2 and 1, with
  target 4, is made
- **THEN** it reads `10 D6 · 4+: 5 successes · total 34`

#### Scenario: [dice.summary#one-success] One success
- **WHEN** the summary of a roll of two D6s showing 6 and 1, with target 6, is made
- **THEN** it reads `2 D6 · 6+: 1 success · total 7`

#### Scenario: [dice.summary#mixed] Mixed dice
- **WHEN** the summary of a roll of a D3 showing face 5, an Artillery die showing face 6 and a
  Scatter die showing face 1 with heading 1355, with no target, is made
- **THEN** it reads `1 D3, 1 Artillery, 1 Scatter · total 3 · Artillery Misfire · Scatter Hit! 136°`

#### Scenario: [dice.summary#wrap] A heading that rounds to 360°
- **WHEN** the summary of a roll of a Scatter die showing face 3 with heading 3597 is made
- **THEN** it reads `1 Scatter · Scatter 0°`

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

### Requirement: [dice.controls] Choosing and rolling dice
The controls SHALL show a count for D6, D3, Artillery and Scatter, each with buttons "Fewer
<kind>" and "More <kind>", starting at 1 D6 and none of the others. The counts add up to at
most 50: at 50 every "More" button is disabled. A "Target" choice offers "None" and "2+" to
"6+", starting at "None". "Roll", disabled at 0 dice, draws (`dice.draw`) and applies a
`dice.roll` of the D6s, then the D3s, Artillery and Scatter dice. Rolling works in measure mode.

#### Scenario: [dice.controls#roll] Rolling a chosen set
- **GIVEN** a new game with the panel open, and a random source that always returns 2
- **WHEN** "More D6" is clicked twice, "More Scatter" once, "5+" is chosen as the target and
  "Roll" is clicked
- **THEN** one `dice.roll` is applied, whose args hold three D6s showing 3 and a Scatter die
  showing face 3 with heading 2, in that order, with target 5 and seed 2

#### Scenario: [dice.controls#cap] At most 50 dice
- **GIVEN** the panel open, with the D6 count raised to 49
- **WHEN** "More Artillery" is clicked
- **THEN** the counts are 49 D6 and 1 Artillery, and all four "More" buttons are disabled
- **AND** after "Fewer D6" is clicked, all four "More" buttons are enabled

#### Scenario: [dice.controls#empty] No dice chosen
- **GIVEN** the panel open, with its starting counts
- **WHEN** "Fewer D6" is clicked
- **THEN** every count is 0 and "Roll" is disabled

### Requirement: [dice.result] The latest roll
The panel SHALL show the game's latest roll as its log line (`dice.log`) and, for D6s and D3s
if present, a row each counting every face value: `1s` to `6s` for D6s, `1s` to `3s` for D3s.
With no rolls it shows `No rolls yet`. It follows every change to the game: rolls, undo, redo,
loading and a new game.

#### Scenario: [dice.result#counts] Counts per face
- **GIVEN** the panel open
- **WHEN** a `dice.roll` of ten D6s showing 1, 2, 3, 4, 5, 6, 6, 4, 2 and 1 and a D3 showing
  face 3, with target 4, is applied
- **THEN** the latest roll reads `1. Roll: 10 D6, 1 D3 · 4+: 5 successes · total 36`
- **AND** the D6 row reads 1s 2, 2s 2, 3s 1, 4s 2, 5s 1 and 6s 2, and the D3 row reads 1s 0,
  2s 1 and 3s 0

#### Scenario: [dice.result#none] No rolls yet
- **GIVEN** a new game with the panel open
- **WHEN** a `dice.roll` is applied and then undone
- **THEN** the latest roll reads `No rolls yet` and no face counts are shown

### Requirement: [dice.rerolls] Reroll buttons
Below the latest roll the panel SHALL show "Reroll failed", "Reroll successes" and "Roll
again". The first two draw (`dice.draw`) and apply a `dice.reroll` of `failed` or `successes`,
and are enabled only when it would succeed (`dice.reroll`). "Roll again" draws and applies a
`dice.roll` of the latest roll's kinds, in its order, with its target, and is enabled when
there is a roll. None of them changes the roll controls.

#### Scenario: [dice.rerolls#enabled] Which buttons are enabled
- **GIVEN** the panel open on a game whose latest roll is D6s showing 4 and 5, with target 4
- **THEN** "Reroll failed" is disabled, and "Reroll successes" and "Roll again" are enabled
- **AND** on a new game all three are disabled

#### Scenario: [dice.rerolls#failed] Rerolling failures from the panel
- **GIVEN** the panel open on a game whose only roll is D6s showing 1, 4, 2 and 6, with target
  4, and a random source that always returns 4
- **WHEN** "Reroll failed" is clicked
- **THEN** the latest roll's D6s show 5, 4, 5 and 6
- **AND** it reads `2. Reroll failed (2): 4 D6 · 4+: 4 successes · total 20`

#### Scenario: [dice.rerolls#again] Rolling the same dice again
- **GIVEN** the panel open with 1 D6 in the controls, on a game whose latest roll is two D6s
  and a Scatter die, with target 3
- **WHEN** "Roll again" is clicked
- **THEN** a `dice.roll` of two D6s then a Scatter die, with target 3, is applied
- **AND** the controls still show 1 D6 and none of the others

### Requirement: [dice.log] The roll log
Below the reroll buttons the panel SHALL list every roll of the game, newest first, one line
each: `N. Label: summary`. `N` numbers the rolls from 1, oldest first. `Label` is `Roll`, or
`Reroll failed (K)` or `Reroll successes (K)` for a reroll of `K` dice. The summary is
`dice.summary`'s. The log follows every change to the game.

#### Scenario: [dice.log#lines] Three rolls
- **GIVEN** a new game with the panel open
- **WHEN** a `dice.roll` of two D6s showing 2 and 5 with target 4 is applied, then a
  `dice.reroll` of `failed` with face 6, then a `dice.roll` of an Artillery die showing 4
- **THEN** the log reads, top to bottom, `3. Roll: 1 Artillery · Artillery 8`,
  `2. Reroll failed (1): 2 D6 · 4+: 2 successes · total 11` and
  `1. Roll: 2 D6 · 4+: 1 success · total 7`

#### Scenario: [dice.log#undo] Undo and redo a roll
- **GIVEN** the game of `dice.log#lines`
- **WHEN** the last command is undone
- **THEN** the log's top line is `2. Reroll failed (1): 2 D6 · 4+: 2 successes · total 11`
- **AND** after a redo it is `3. Roll: 1 Artillery · Artillery 8` again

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

### Requirement: [dice.tray-failed] Failed dice are dimmed
When the latest roll has a target, each D6 below the target SHALL be drawn at 40% opacity in
the tray, and every other die fully opaque.

#### Scenario: [dice.tray-failed#dim] A failed and a successful die
- **GIVEN** a new game
- **WHEN** a `dice.roll` of D6s showing 2 and 5, with target 4, is applied and 1200 ms of
  frames pass
- **THEN** `die:0` is drawn at opacity 0.4 and `die:1` at opacity 1

### Requirement: [dice.tumble] Dice tumble onto their results
When a `dice.roll` or `dice.reroll` is applied in this page, its new dice SHALL tumble into the
tray for 1200 ms and then rest (`dice.tray`). On a reroll only the rerolled dice move. A die's
pose at each moment depends only on the command and the roll it applies to, so a command always
shows the same tumble. Undo, redo, loading and a new game show the dice at rest at once, and so
does a roll when the player prefers reduced motion.

#### Scenario: [dice.tumble#lands] A tumble ends on the result
- **GIVEN** a new game
- **WHEN** a `dice.roll` of one D6 showing 4 is applied and frames of 16 ms pass
- **THEN** after 600 ms `die:0` is more than 1 mm or 1° away from its resting pose
- **AND** after 1200 ms it is at its resting pose within 0.01 mm and 0.01°, with face 4 up

#### Scenario: [dice.tumble#same] The same command tumbles the same way
- **GIVEN** two new games
- **WHEN** the same `dice.roll` of three D6s and a Scatter die is applied to each
- **THEN** every die's pose is the same in both, within 0.001 mm and 0.001°, at 0, 300, 600
  and 900 ms

#### Scenario: [dice.tumble#reroll] Only rerolled dice move
- **GIVEN** a game whose latest roll, at rest, is D6s showing 1, 4, 2 and 6, with target 4
- **WHEN** a `dice.reroll` of `failed` with faces 3 and 5 is applied and 300 ms of frames pass
- **THEN** `die:1` and `die:3` are at their resting poses, and `die:0` and `die:2` are not

#### Scenario: [dice.tumble#undo] Undo shows the earlier roll at rest
- **GIVEN** the game of `dice.tumble#reroll`, 300 ms after the reroll
- **WHEN** the reroll is undone and one frame passes
- **THEN** every die is at its resting pose for the roll before the reroll

#### Scenario: [dice.tumble#reduced-motion] Reduced motion
- **GIVEN** a new game in a browser that prefers reduced motion
- **WHEN** a `dice.roll` of two D6s is applied and one frame passes
- **THEN** both dice are at their resting poses

#### Scenario: [dice.tumble#interrupted] A roll during a tumble
- **GIVEN** a `dice.roll` of five D6s applied 300 ms ago
- **WHEN** a `dice.roll` of two D6s is applied
- **THEN** there are only `die:0` and `die:1`, and both tumble from the start of their 1200 ms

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
