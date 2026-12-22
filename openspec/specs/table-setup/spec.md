# table-setup Specification

## Purpose

Table setup sets the table's size and shows where each side deploys: deployment zones and
dividing lines from a built-in catalogue of maps, drawn on the table as game state.

## Requirements

### Requirement: [deploy.zone] A deployment zone
A zone SHALL be `{ id, name, side, outline }`: `id` as `state.ids` says; `name` 1 to 40
characters, not all spaces; `side` one of `a`, `b` or `neutral`; `outline` a list of 3 to 200
points `{ x, y }`, each a multiple of 0.1 mm, no two consecutive points equal (the last and
first included). Decoding text that breaks a rule fails with `invalid-shape` at the offending
path.

#### Scenario: [deploy.zone#json] A zone as JSON
- **WHEN** the text
  `{"id":"Z1oneXq8_Pw3rTz-k7Ld5","name":"Deployment Zone A","side":"a","outline":[{"x":-914.5,"y":304.8},{"x":914.5,"y":304.8},{"x":914.5,"y":609.5},{"x":-914.5,"y":609.5}]}`
  is decoded as a zone and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [deploy.zone#invalid] Invalid zones
- **WHEN** that zone's `"side":"a"` is replaced, in turn, by `"side":"c"`, its name by `"   "`,
  its outline by its first two points, its first point's `"x":-914.5` by `"x":-914.55`, and
  its second point by a copy of its first, and each is decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `side`, `name`,
  `outline`, `outline.0.x` and `outline.1`

### Requirement: [deploy.line] A deployment line
A line SHALL be `{ id, from, to }`: `id` as `state.ids` says, and `from` and `to` points
`{ x, y }`, each a multiple of 0.1 mm, not equal to each other. Decoding text that breaks a
rule fails with `invalid-shape` at the offending path.

#### Scenario: [deploy.line#json] A line as JSON
- **WHEN** the text
  `{"id":"L1ineXq8_Pw3rTz-k7Ld5","from":{"x":-160,"y":-320},"to":{"x":-160,"y":320}}` is
  decoded as a line and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [deploy.line#invalid] A line of no length
- **WHEN** that line with `to` replaced by `{"x":-160,"y":-320}` is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `to`

### Requirement: [deploy.state] The game state's deployment
A game state's optional `deployment` field, after `looseTokens`, SHALL be `{ zones, lines }`:
lists of zones and lines in drawing order, later ones on top, at most 100 of each, not both
empty. A game with neither has no `deployment` field. A zone's or line's ID differs from every
other zone's, line's, stand's, unit's, terrain piece's and loose token's. Breaking a rule fails
decoding with `invalid-shape` at the offending path.

#### Scenario: [deploy.state#json] A game with a deployment as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"deployment":{"zones":[],"lines":[{"id":"L1ineXq8_Pw3rTz-k7Ld5","from":{"x":0,"y":-609.5},"to":{"x":0,"y":609.5}}]}`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [deploy.state#invalid] Invalid deployments
- **WHEN** that game's `deployment` is replaced, in turn, by `{"zones":[],"lines":[]}`, and by
  one whose only line has the ID `V1StGXR8_Z5jdHi6B-myT` of the game's stand, and each is
  decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `deployment` and
  `deployment.lines.0.id`

#### Scenario: [deploy.state#none] A game without a deployment
- **WHEN** a new game with the IDs of `state.model#example` is encoded as JSON
- **THEN** the text is exactly that of `state.model#example`, with no `deployment`

### Requirement: [setup.command] Setting up the table
The `table.setup` command `{ width, depth, deployment? }` SHALL set the table's width and depth
and replace the game's deployment with `deployment` (`deploy.state`), or remove it when
`deployment` is left out. The mat and every stand, unit, terrain piece, roll and loose token
are unchanged. `width` and `depth` are whole mm from 300 to 3600; anything else fails to
decode with `invalid-shape`. Setting the current values succeeds with an equal state.

#### Scenario: [setup.command#resize] A Battle March table with a line
- **GIVEN** a new game
- **WHEN** `table.setup` with `width` 1118, `depth` 762 and a deployment of one line
  `L1ineXq8_Pw3rTz-k7Ld5` from (0, −381) to (0, 381) is applied
- **THEN** the table is 1118 × 762 mm with the mat `grass`, its deployment is exactly that
  line, and the stand and unit are unchanged
- **AND** after undo the table is 1829 × 1219 mm with no deployment, and after redo it is
  1118 × 762 mm with the line again

#### Scenario: [setup.command#clear] Leaving out the deployment removes it
- **GIVEN** a game whose deployment has one zone
- **WHEN** `table.setup` with `width` 1829 and `depth` 1219 and no `deployment` is applied
- **THEN** the game state has no `deployment` field

#### Scenario: [setup.command#json] The command as JSON
- **WHEN** `{"type":"table.setup","args":{"width":960,"depth":640,"deployment":{"zones":[],"lines":[{"id":"L1ineXq8_Pw3rTz-k7Ld5","from":{"x":-480,"y":0},"to":{"x":480,"y":0}}]}}}`
  is decoded as a command and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [setup.command#sizes] Sizes out of range
- **WHEN** `{"type":"table.setup","args":{"width":299,"depth":640}}`,
  `{"type":"table.setup","args":{"width":960,"depth":3601}}` and
  `{"type":"table.setup","args":{"width":960.5,"depth":640}}` are decoded as commands
- **THEN** each fails with the error code `invalid-shape`, at the paths `args.width`,
  `args.depth` and `args.width`

### Requirement: [setup.command-errors] Why setting up the table fails
`table.setup` SHALL fail with `off-table`, changing nothing, when any stand's base at its
facing (`state.on-table`), terrain piece's centre (`terrain.on-table`) or loose token's centre
(`loose.add`) would be off the new table. It fails with `duplicate-id` when a zone's or line's
ID is a stand's, unit's, terrain piece's or loose token's ID.

#### Scenario: [setup.command-errors#stand] A stand near the edge
- **GIVEN** a game whose only stand, 25 × 25 mm facing 0, is at (800, 0)
- **WHEN** `table.setup` with `width` 1219 and `depth` 1219 is applied
- **THEN** it returns the error code `off-table` and the table is still 1829 × 1219 mm
- **AND** with the stand at (597, 0) the same command succeeds (597 + 12.5 = 609.5)

#### Scenario: [setup.command-errors#terrain-token] A terrain piece and a loose token
- **GIVEN** a game with no stands and a `hill` centred at (400, 0), and a separate game with no
  stands and an objective loose token at (0, 400)
- **WHEN** `table.setup` with `width` 610 and `depth` 610 is applied to each
- **THEN** each returns the error code `off-table`
- **AND** with `width` 800 and `depth` 800 the hill's game succeeds, and the token's game
  succeeds too

#### Scenario: [setup.command-errors#duplicate-id] A line with a stand's ID
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT`
- **WHEN** `table.setup` with `width` 1829, `depth` 1219 and one line with ID
  `V1StGXR8_Z5jdHi6B-myT` is applied
- **THEN** it returns the error code `duplicate-id` and the game is unchanged

### Requirement: [setup.sizes] The table size presets
There SHALL be seven size presets, in this order, each with a name and a size in mm: "6 × 4 ft"
1829 × 1219; "4 × 4 ft" 1219 × 1219; "3 × 3 ft" 914 × 914; "3 × 2 ft" 914 × 610; "2 × 2 ft"
610 × 610; "Battle March (44 × 30 in)" 1118 × 762; "Triumph! (960 × 640 mm)" 960 × 640.
Sizes are width (x, across) × depth (y).

#### Scenario: [setup.sizes#list] The presets in order
- **WHEN** the size presets are listed
- **THEN** there are seven, with the names and sizes above in that order

### Requirement: [deploy.catalog] The deployment maps
The maps SHALL be in four groups, in this order, each map with a name: "The Old World" (table
1829 × 1219): Open Battle, Flank Attack, Meeting Engagement, Mountain Pass, Break Point,
Command and Control; "Battle March" (table 1118 × 762): Pitched Battle, Close Encounter,
Opposed Flanks, Meeting Engagement, Mountain Pass, Outflank; "Triumph!" (table 960 × 640):
Terrain boxes, Deployment zones; "Grids" (no table size): Halves, Thirds, Quarters, 3 × 2, 3 × 3.

#### Scenario: [deploy.catalog#groups] Groups, maps and mirroring
- **WHEN** the catalogue is listed
- **THEN** it holds the four groups with the maps and table sizes above, in order
- **AND** exactly these maps can be mirrored (`deploy.mirror`): The Old World's Meeting
  Engagement, and Battle March's Close Encounter, Opposed Flanks, Meeting Engagement and
  Outflank

### Requirement: [deploy.zones-geometry] How a map's zones are laid out
A map's zones SHALL be laid out on its group's table, with x from −W/2 to W/2 and y from −D/2
to D/2, in the order and with the names, sides and outlines its scenario gives. Zone A is to
the north or west, zone B to the south or east. Distances in inches are converted at 25.4 mm
and every point rounded to 0.1 mm.

#### Scenario: [deploy.zones-geometry#open-battle] Open Battle and Command and Control
- **WHEN** Open Battle, and Command and Control, are laid out
- **THEN** each is two zones: "Deployment Zone A" side `a`, (−914.5, 304.8), (914.5, 304.8),
  (914.5, 609.5), (−914.5, 609.5); and "Deployment Zone B" side `b`, (−914.5, −609.5),
  (914.5, −609.5), (914.5, −304.8), (−914.5, −304.8)

#### Scenario: [deploy.zones-geometry#flank-attack] Flank Attack
- **WHEN** Flank Attack is laid out
- **THEN** it is six zones, each a rectangle given by its x and y ranges: "Deployment Zone A"
  `a` x −457.3 to 457.3, y 304.8 to 609.5; "Right Flank" `a` x −914.5 to −457.3, same y;
  "Left Flank" `a` x 457.3 to 914.5, same y; "Deployment Zone B" `b` x −457.3 to 457.3, y
  −609.5 to −304.8; "Left Flank" `b` x −914.5 to −457.3, same y; "Right Flank" `b` x 457.3 to
  914.5, same y
- **AND** each rectangle's outline runs from its south-west corner anticlockwise

#### Scenario: [deploy.zones-geometry#old-world-meeting] The Old World's Meeting Engagement
- **WHEN** The Old World's Meeting Engagement is laid out
- **THEN** it is two triangles, 6" either side of the diagonal from (−914.5, −609.5) to
  (914.5, 609.5): "Deployment Zone A" `a`, (−914.5, −426.4), (639.7, 609.5), (−914.5, 609.5);
  and "Deployment Zone B" `b`, (−639.7, −609.5), (914.5, −609.5), (914.5, 426.4)

#### Scenario: [deploy.zones-geometry#mountain-break] Mountain Pass and Break Point
- **WHEN** The Old World's Mountain Pass and Break Point are laid out
- **THEN** Mountain Pass is "Deployment Zone A" `a` x −914.5 to −304.8 and "Deployment Zone B"
  `b` x 304.8 to 914.5, both y −609.5 to 609.5
- **AND** Break Point is "Deployment Zone A" `a` y 228.6 to 609.5 and "Deployment Zone B" `b`
  y −609.5 to −228.6, both x −685.9 to 685.9, each outline from its south-west corner
  anticlockwise

#### Scenario: [deploy.zones-geometry#battle-march-strips] Battle March strips
- **WHEN** Battle March's Pitched Battle, Meeting Engagement and Mountain Pass are laid out
- **THEN** each is "Deployment Zone A" `a` then "Deployment Zone B" `b`, rectangles from their
  south-west corners anticlockwise: Pitched Battle A x −559 to 559, y 190.5 to 381, B x −559 to
  559, y −381 to −190.5; Meeting Engagement A x −559 to 279.6, y 190.5 to 381, B x −279.6 to
  559, y −381 to −190.5; Mountain Pass A x −559 to −279.4, B x 279.4 to 559, both y −381 to 381

#### Scenario: [deploy.zones-geometry#slants] Opposed Flanks and Outflank
- **WHEN** Opposed Flanks and Outflank are laid out
- **THEN** Opposed Flanks is "Deployment Zone A" `a` (−559, 76.2), (559, 381), (−559, 381) and
  "Deployment Zone B" `b` (−559, −381), (559, −381), (559, −76.2)
- **AND** Outflank is "Deployment Zone A" `a` (−559, −381), (0, 381), (−559, 381) and
  "Deployment Zone B" `b` (0, −381), (559, −381), (559, 381)

#### Scenario: [deploy.zones-geometry#close-encounter] Close Encounter
- **WHEN** Close Encounter is laid out
- **THEN** "Deployment Zone A" `a` is (−559, 381), (−559, 0), then the 19 points
  (190.5·cos θ, 190.5·sin θ) for θ = 180°, 175°, …, 90°, then (0, 381), 22 points, among them
  (−190.5, 0), (−134.7, 134.7), (−16.6, 189.8) and (0, 190.5)
- **AND** "Deployment Zone B" `b` is zone A's points, in the same order, each turned to
  (−x, −y)

### Requirement: [deploy.lines-geometry] Triumph! and grid lines
A map's lines SHALL run across the whole table they are laid out on, from edge to edge: lines
at a fixed x first, west to east, each from (x, −D/2) to (x, D/2), then lines at a fixed y,
south to north, each from (−W/2, y) to (W/2, y), every value rounded to 0.1 mm. Grids are laid
out on the size chosen with them; maps outside "Triumph!" and "Grids" have no lines.

#### Scenario: [deploy.lines-geometry#triumph] Triumph! terrain boxes
- **WHEN** Terrain boxes is laid out
- **THEN** it has no zones and three lines: x = −160, x = 160 and y = 0, on the 960 × 640 mm
  table

#### Scenario: [deploy.lines-geometry#grids] Grids on a 6 × 4 ft table
- **WHEN** each grid is laid out on a 1829 × 1219 mm table
- **THEN** Halves is y = 0; Thirds is x = −304.8 and x = 304.8; Quarters is x = 0 and y = 0;
  3 × 2 is x = −304.8, x = 304.8 and y = 0; 3 × 3 is x = −304.8, x = 304.8, y = −203.2 and
  y = 203.2
- **AND** Thirds' first line runs from (−304.8, −609.5) to (−304.8, 609.5)

### Requirement: [deploy.mirror] Mirroring a map
Mirroring a map SHALL turn every point (x, y) of its zones and lines to (−x, y), keeping
their order, names and sides, so the sides' zones swap east and west.

#### Scenario: [deploy.mirror#outflank] Outflank mirrored
- **WHEN** Outflank is laid out mirrored
- **THEN** "Deployment Zone A" `a` is (559, −381), (0, 381), (559, 381) and "Deployment Zone B"
  `b` is (0, −381), (−559, −381), (−559, 381)

### Requirement: [setup.dialog] The "Table setup" dialog
"Setup…" in the Table menu SHALL open the "Table setup" dialog with: "Size", a list of the
presets (`setup.sizes`) then "Custom"; "Width" and "Depth" in the chosen units (`measure.units`)
with one decimal, editable only with Custom; "Deployment", "Keep current" (only if the game has
a deployment), "None", then the catalogue by group (`deploy.catalog`); "Mirror"; and the
buttons "Apply" and "Cancel".

#### Scenario: [setup.dialog#new-game] Opening on a new game
- **GIVEN** a new game, units Inches
- **WHEN** "Setup…" is chosen in the "Table" menu
- **THEN** the "Table setup" dialog is open with Size "6 × 4 ft", Width 72.0 and Depth 48.0,
  both disabled, Deployment "None" with no "Keep current" option, and Mirror unchecked and
  disabled

#### Scenario: [setup.dialog#custom-size] Opening on a custom size
- **GIVEN** a game whose table is 1000 × 700 mm and has a deployment, units Centimetres
- **WHEN** the "Table setup" dialog is opened
- **THEN** Size is "Custom", Width reads 100.0 and Depth 70.0, both enabled, and Deployment is
  "Keep current"

#### Scenario: [setup.dialog#cancel] Cancel changes nothing
- **GIVEN** the "Table setup" dialog is open on a new game and Size was set to "2 × 2 ft"
- **WHEN** "Cancel" is clicked, or Escape is pressed
- **THEN** the dialog is closed and no command was applied

### Requirement: [setup.dialog-choices] What choosing a size or a map does
Choosing a size preset SHALL fill Width and Depth with its size. Choosing a map from a group
with a table size selects that group's size preset; Grids, "Keep current" and "None" leave Size
alone. Mirror is enabled only for a map that can be mirrored, and is unchecked whenever the
Deployment choice changes.

#### Scenario: [setup.dialog-choices#map-size] A Battle March map picks its size
- **GIVEN** the "Table setup" dialog is open on a new game, units Inches
- **WHEN** Deployment is set to Battle March's "Outflank"
- **THEN** Size is "Battle March (44 × 30 in)", Width reads 44.0 and Depth 30.0, and Mirror is
  enabled and unchecked
- **AND** after Deployment is set to Grids' "Thirds", Size is still "Battle March (44 × 30
  in)" and Mirror is disabled

### Requirement: [setup.dialog-apply] Applying the setup
"Apply" SHALL apply one `table.setup` with the chosen size and deployment (the map laid out,
mirrored if checked, with new IDs; or the current one; or none) and close the dialog. With the
current size and "Keep current", or "None" on a game without a deployment, it applies nothing.
If the command fails with `off-table`, the dialog stays open and shows "Some pieces would be
off the table. Move them first."

#### Scenario: [setup.dialog-apply#map] Applying Open Battle on 6 × 4
- **GIVEN** the "Table setup" dialog is open on a new game
- **WHEN** Deployment is set to The Old World's "Open Battle" and "Apply" is clicked
- **THEN** exactly one `table.setup` with `width` 1829 and `depth` 1219 is applied, the game's
  deployment holds the two zones of `deploy.zones-geometry#open-battle` with new IDs and no
  lines, and the dialog is closed
- **AND** one undo removes the deployment

#### Scenario: [setup.dialog-apply#keep] Keeping the zones on a new size
- **GIVEN** a game with Open Battle's zones, and the "Table setup" dialog open on it
- **WHEN** Size is set to "4 × 4 ft" and "Apply" is clicked
- **THEN** the table is 1219 × 1219 mm and the zones are the same, with the same IDs and
  points

#### Scenario: [setup.dialog-apply#nothing] Nothing changed
- **GIVEN** a new game and the "Table setup" dialog open on it
- **WHEN** "Apply" is clicked
- **THEN** no command is applied and the dialog is closed

#### Scenario: [setup.dialog-apply#off-table] Pieces in the way
- **GIVEN** a new game whose stand was moved to (800, 0), and the "Table setup" dialog open
- **WHEN** Size is set to "2 × 2 ft" and "Apply" is clicked
- **THEN** no command is applied, the dialog is still open, and it shows "Some pieces would be
  off the table. Move them first."

### Requirement: [setup.dialog-validation] Invalid custom sizes
With Size "Custom", Width and Depth SHALL be numbers with at most one decimal from 12 to 141
in, or from 30 to 360 cm, converted to whole mm with `Math.round` (1 in = 25.4 mm). A field
that isn't shows "Enter a size from 12 to 141 in." (or "Enter a size from 30 to 360 cm.") and
disables "Apply".

#### Scenario: [setup.dialog-validation#ranges] Custom sizes in inches
- **GIVEN** the "Table setup" dialog open on a new game, units Inches, with Size "Custom"
- **WHEN** Width is set to 11.9, then 141.1, then 40.25, then 40, and Depth to 30.5
- **THEN** "Enter a size from 12 to 141 in." shows for each bad Width and "Apply" is disabled
  while it shows
- **AND** after "Apply" the table is 1016 × 775 mm

### Requirement: [deploy.render] Zones and lines are drawn on the table
Each zone SHALL be drawn as its outline filled in its side's colour (`a` `#d64545`, `b`
`#3d6fd6`, `neutral` `#9e9e9e`) at 25% opacity, with a 2 mm edge in that colour, and its name
in that colour flat at its area centroid, read from the south. Each line is a white band 2 mm
wide. They lie on the ground (`terrain.drape`) under terrain, stands and tokens, are cut at the
table's edges, ignore the theme, and are never picked.

#### Scenario: [deploy.render#open-battle] Open Battle on the table
- **GIVEN** a game with Open Battle's zones, `A` then `B`
- **WHEN** the next frame is rendered
- **THEN** there are objects `deploy-zone:<A>` and `deploy-zone:<B>`, whose fills span x
  −914.5 to 914.5 and y 304.8 to 609.5, and y −609.5 to −304.8, in plan within 0.5 mm,
  coloured `#d64545` and `#3d6fd6` at opacity 0.25
- **AND** `deploy-label:<A>` reads "Deployment Zone A" centred within 1 mm of (0, 457.2)

#### Scenario: [deploy.render#clip] A line past a smaller table
- **GIVEN** a game with a line from (0, −609.5) to (0, 609.5) on a 1219 × 610 mm table
- **WHEN** the next frame is rendered
- **THEN** the drawn `deploy-line:<id>` spans y −305 to 305 in plan within 0.5 mm

#### Scenario: [deploy.render#not-picked] Stands are dragged through a zone
- **GIVEN** a game with Open Battle's zones and a stand at (0, 400), inside zone A
- **WHEN** the stand is left-dragged to (0, 0) and released, and then the left button is pressed
  and released over table point (300, 500)
- **THEN** the stand is at (0, 0), and the click cleared the selection as on empty table

### Requirement: [deploy.show] Showing and hiding the deployment
A "Show deployment" checkbox item in the Table menu SHALL show or hide every zone, zone label
and line, checked by default. The choice is stored in `localStorage` under the key
`wargaming.show-deployment` as JSON text `true` or `false`, and restored on load; anything else
means shown. Applying a setup with a deployment from the dialog turns it on.

#### Scenario: [deploy.show#toggle] Hiding and showing
- **GIVEN** no saved choice, and a game with Open Battle's zones
- **WHEN** "Show deployment" is chosen in the "Table" menu, and the page is reloaded
- **THEN** it was checked before the choice, no `deploy-` object is visible after it,
  `localStorage["wargaming.show-deployment"]` is exactly `false`, and after the reload "Show
  deployment" is still unchecked

#### Scenario: [deploy.show#apply] Applying a map shows it
- **GIVEN** "Show deployment" is unchecked
- **WHEN** The Old World's "Mountain Pass" is applied from the "Table setup" dialog
- **THEN** "Show deployment" is checked and both zones are visible

### Requirement: [setup.view] The view follows the table's size
When "Apply" changes the table's size, the camera SHALL return to the initial overview of the
new table (`camera.initial`). When undo or redo changes it, the focus is clamped to the new
table's limits (`camera.pan-bounds`). The dice tray follows the south edge (`dice.tray`).

#### Scenario: [setup.view#apply] A 2 × 2 ft table is framed
- **GIVEN** a new game in a 3D view 1280 × 720 px, with the camera panned to focus (500, 200)
- **WHEN** "2 × 2 ft" is applied from the "Table setup" dialog
- **THEN** the focus is (0, 0), yaw 0°, pitch 20°, all four corners of the 610 × 610 mm table
  project inside the view, and `dice-tray` is centred at (0, −435)

#### Scenario: [setup.view#undo] Undo clamps the focus
- **GIVEN** a game on a 1829 × 1219 mm table, resized by `table.setup` to 610 × 610 mm, then
  undone, with the camera panned to focus (900, 0)
- **WHEN** redo is done
- **THEN** the focus is at (305, 0)

### Requirement: [deploy.triumph-zones] Triumph! deployment zones
"Deployment zones" SHALL be, on the 960 × 640 mm table, two zones 8 MU (160 mm) deep along the
north and south edges, across the table's full width, and the three lines of "Terrain boxes",
whose lines x = ±160 also bound the centre third.

#### Scenario: [deploy.triumph-zones#layout] The zones and lines
- **WHEN** Deployment zones is laid out
- **THEN** its zones are "Deployment Zone A" side `a`, (−480, 160), (480, 160), (480, 320),
  (−480, 320), then "Deployment Zone B" side `b`, (−480, −320), (480, −320), (480, −160),
  (−480, −160)
- **AND** its lines run from (−160, −320) to (−160, 320), from (160, −320) to (160, 320), and
  from (−480, 0) to (480, 0), in that order
