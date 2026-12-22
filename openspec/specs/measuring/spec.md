# measuring Specification

## Purpose

Measuring lets the player check distances on the table with a ruler and a range ring, in
inches or centimetres. It is view state, like the camera: it never changes the game state.

## Requirements

### Requirement: [measure.mode] Measure mode has a Ruler and a Range tool
The toolbar's "Ruler" and "Range" buttons, and the keys in the physical M and R positions, SHALL
turn measure mode on with that tool, switch to it from the other tool, or turn measure mode off
if it is the current tool. The current tool's button shows as pressed. The app starts with
measure mode off. The keys do nothing while a menu or dialog is open or a drag is in progress.

#### Scenario: [measure.mode#buttons] Toolbar buttons
- **GIVEN** the app has loaded
- **WHEN** "Ruler" is clicked, then "Range", then "Range" again
- **THEN** before the clicks neither button is pressed; after them "Ruler" alone is pressed,
  then "Range" alone, then neither

#### Scenario: [measure.mode#keys] M and R keys
- **GIVEN** the app has loaded
- **WHEN** M is pressed, then R, then R again, then M
- **THEN** the tool is Ruler, then Range, then measure mode is off, then the tool is Ruler

#### Scenario: [measure.mode#azerty] Physical position on AZERTY
- **GIVEN** an AZERTY layout and the app has loaded
- **WHEN** the key in the physical M position (labelled `,`) is pressed
- **THEN** the tool is Ruler

#### Scenario: [measure.mode#menu-open] Keys do nothing in a menu
- **GIVEN** the Theme menu is open
- **WHEN** M is pressed
- **THEN** measure mode is still off

### Requirement: [measure.exclusive] Measure mode pauses stand tools
While measure mode is on, the left button SHALL only measure: it never selects, moves or turns
a stand. The selection is kept and still highlighted, the rotate handle is hidden, "Delete" is
disabled, and Q, E, Delete and Backspace do nothing. Right-drag, Ctrl+left-drag, the wheel,
the pan keys, Home and edge panning work as usual. The cursor over the 3D view is `crosshair`.

#### Scenario: [measure.exclusive#no-move] Dragging a stand measures instead
- **GIVEN** a new game in the default view with its stand selected, and the Ruler tool on
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (300, 0) and released
- **THEN** no command is applied, the stand is at (0, 0) and still selected, and a ruler is
  shown

#### Scenario: [measure.exclusive#paused] Handle, Delete and turn keys paused
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the Ruler tool is turned on, and E, Delete and Backspace are pressed
- **THEN** no rotate handle is drawn, the "Delete" button is disabled, and no command is applied
- **AND** after the Ruler tool is turned off, the rotate handle is drawn again and "Delete" is
  enabled

#### Scenario: [measure.exclusive#camera] The camera still moves
- **GIVEN** a new game with focus (0, 0), distance 1000 mm, yaw 0° and pitch 20°, and the Ruler
  tool on
- **WHEN** the right button is dragged 100 px right, and then W is held for 0.5 s
- **THEN** yaw is 30°, and the focus has moved toward the yaw direction

#### Scenario: [measure.exclusive#cursor] Crosshair cursor
- **GIVEN** a new game in the default view
- **WHEN** R is pressed and the pointer moves over empty table, then over the stand, and then R
  is pressed again with the pointer still over the stand
- **THEN** the cursor is `crosshair`, then `crosshair`, then `grab`

### Requirement: [measure.ruler] The ruler measures between its two ends
With the Ruler tool, a left-drag (Ctrl not held) SHALL draw a ruler: a line on the table and a
label at its midpoint with the line's length (`measure.format`). An end over a stand sits on
that stand's footprint, at its closest point to the other end (`state.distance`); an end over
the stand the drag started on is the table point under the pointer. It updates as the pointer
moves and stays after release.

#### Scenario: [measure.ruler#points] Point to point
- **GIVEN** a game with no stands, in the close view (focus (0, 0), distance 500 mm, yaw 0°,
  pitch 0°), units Inches, and the Ruler tool on
- **WHEN** the left button is pressed over table point (−50, 0), moved to the one over
  (51.6, 0) and released
- **THEN** a ruler runs from (−50, 0) to (51.6, 0), each end within 1 mm, and its label reads
  `4.0"`

#### Scenario: [measure.ruler#point-to-stand] Point to a base edge
- **GIVEN** a game with only a round stand `B` 25 mm across at (100, 0), in the close view
  (focus (0, 0), distance 500 mm, yaw 0°, pitch 0°), units Inches, and the Ruler tool on
- **WHEN** the left button is pressed over table point (−14.1, 0), moved to the one over
  (100, 0) and released
- **THEN** the ruler runs from (−14.1, 0) to (87.5, 0), each end within 1 mm, and its label
  reads `4.0"`

#### Scenario: [measure.ruler#edges] Base edge to base edge
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (114, 0), units Inches, and the Ruler tool on
- **WHEN** the left button is pressed over table point (5, 5), inside `A`, moved to the one over
  (114, 0) and released
- **THEN** the ruler runs from (12.5, 0) to (101.5, 0), each end within 0.01 mm, and its label
  reads `3.5"`

#### Scenario: [measure.ruler#corners] Corner to corner
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (100, 100), units Centimetres, and the Ruler tool on
- **WHEN** `A` is left-dragged from its centre to the screen point over `B`'s centre and
  released
- **THEN** the ruler runs from (12.5, 12.5) to (87.5, 87.5), each end within 0.01 mm, and its
  label reads `10.6 cm`

#### Scenario: [measure.ruler#same-stand] Ending on the starting stand
- **GIVEN** the default view of a game with only a 25 × 25 mm rect stand `A` at (0, 0), units
  Inches, and the Ruler tool on
- **WHEN** the left button is pressed over `A`'s centre, moved to the screen point over table
  point (5, 5) and released
- **THEN** the ruler's label reads `0.0"`

#### Scenario: [measure.ruler#live] The ruler follows the pointer
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (114, 0), and the Ruler tool on
- **WHEN** the left button is pressed over `A`'s centre and moved to the screen point over
  table point (60, 40), then to the one over (114, 0), and is still held
- **THEN** the ruler ends within 2 mm of (60, 40) after the first move, and at (101.5, 0)
  within 0.01 mm after the second

### Requirement: [measure.range] The range ring shows everything within a distance
With the Range tool, a left-drag (Ctrl not held) SHALL draw a ring of every table-plane point at
the distance from where the drag started to the table point under the pointer: around a stand,
its footprint grown by that distance; from empty table, a circle. The pointer's end never sits
on a stand. A label at the pointer reads the distance (`measure.format`). The ring is drawn whole,
even beyond the table.

#### Scenario: [measure.range#stand] Ring around a square base
- **GIVEN** a game with only a 25 × 25 mm rect stand `A` at (0, 0), in the close view (focus
  (0, 0), distance 500 mm, yaw 0°, pitch 0°), units Inches, and the Range tool on
- **WHEN** the left button is pressed over `A`'s centre, moved to the screen point over table
  point (0, 114.1) and released
- **THEN** the label reads `4.0"`
- **AND** the ring passes within 1 mm of (0, 114.1), (114.1, 0), (0, −114.1), (−114.1, 0) and
  (84.3, 84.3), the last on the arc round `A`'s corner

#### Scenario: [measure.range#point] Circle from a table point
- **GIVEN** a game with no stands, in the close view (focus (0, 0), distance 500 mm, yaw 0°,
  pitch 0°), units Inches, and the Range tool on
- **WHEN** the left button is pressed over table point (0, 0), moved to the one over
  (0, 101.6) and released
- **THEN** the ring is a circle centred at (0, 0) with radius 101.6 mm, within 1 mm, and the
  label reads `4.0"`

#### Scenario: [measure.range#over-stand] The pointer's end ignores stands
- **GIVEN** a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round stand `B` 25 mm
  across at (114, 0), in the close view (focus (0, 0), distance 500 mm, yaw 0°, pitch 0°),
  units Inches, and the Range tool on
- **WHEN** `A` is left-dragged from its centre to the screen point over `B`'s centre and
  released
- **THEN** the label reads `4.0"` (101.5 mm, to `B`'s centre, not to its edge)

#### Scenario: [measure.range#past-edge] The ring runs past the table edge
- **GIVEN** a game with only a round stand `A` 25 mm across at (850, 0), with the camera at
  focus (850, 100), distance 500 mm, yaw 0° and pitch 0°, units Inches, and the Range tool on
- **WHEN** the left button is pressed over `A`'s centre, moved to the screen point over table
  point (850, 203) and released
- **THEN** the label reads `7.5"` and the ring passes within 1 mm of (1053, 0), beyond the
  table's east edge

### Requirement: [measure.clamp] Measuring stays on the table
A measuring drag SHALL start only on the table. Its free end SHALL be the table point under the
pointer, clamped per axis to the table's edges, and it keeps following the pointer while edge
panning moves the camera.

#### Scenario: [measure.clamp#edge] Ruler past the east edge
- **GIVEN** a game with no stands, with the camera at focus (800, 0), distance 500 mm, yaw 0°
  and pitch 0°, units Inches, and the Ruler tool on
- **WHEN** the left button is pressed over table point (800, 0), moved to the screen point over
  table plane point (1000, 0) and released
- **THEN** the ruler runs from (800, 0) to (914.5, 0), each end within 1 mm, and its label reads
  `4.5"`

#### Scenario: [measure.clamp#outside] A press off the table measures nothing
- **GIVEN** a game with no stands, with the camera at focus (800, 0), distance 500 mm, yaw 0°
  and pitch 0°, and the Ruler tool on
- **WHEN** the left button is pressed over table plane point (1000, 0), moved to the screen
  point over table point (800, 0) and released
- **THEN** no ruler is shown

#### Scenario: [measure.clamp#edge-pan] Edge panning while measuring
- **GIVEN** a new game with focus (0, 0), distance 1000 mm, yaw 0° and pitch 20°, a ruler drag
  in progress from table point (−100, −100)
- **WHEN** the pointer rests in the 3D view's right edge zone for 0.5 s with the button held
- **THEN** the focus has moved east, and the ruler's free end is under the pointer's table
  point, clamped to the table, within 2 mm

### Requirement: [measure.lifetime] One measurement at a time
At most one ruler or ring SHALL be shown. It stays while the camera moves, until a new
measuring drag replaces it, a press and release without movement clears it, Escape clears it,
the tool changes, or measure mode is turned off. Escape during a drag cancels it and leaves
nothing shown; Escape with nothing shown and no drag turns measure mode off.

#### Scenario: [measure.lifetime#stays] Survives camera moves
- **GIVEN** a game with no stands in the default view, the Ruler tool on, and a ruler from
  (−100, 0) to (100, 0)
- **WHEN** W is held for 0.5 s and the wheel scrolls with deltaY −100
- **THEN** the ruler still runs from (−100, 0) to (100, 0)

#### Scenario: [measure.lifetime#replace] A new drag replaces the ruler
- **GIVEN** a game with no stands in the default view, the Ruler tool on, and a ruler from
  (−100, 0) to (100, 0)
- **WHEN** the left button is pressed over table point (0, −200), moved to the one over
  (0, 200) and released
- **THEN** exactly one ruler is shown, running from (0, −200) to (0, 200) within 2 mm

#### Scenario: [measure.lifetime#click] A click clears
- **GIVEN** a game with no stands in the default view, the Ruler tool on, and a ruler shown
- **WHEN** the left button is pressed and released over table point (300, 300) without moving
- **THEN** no ruler or ring is shown and the tool is still Ruler

#### Scenario: [measure.lifetime#escape] Escape clears, then leaves
- **GIVEN** a game with no stands in the default view, the Range tool on, and a ring shown
- **WHEN** Escape is pressed, and then pressed again
- **THEN** after the first, no ring is shown and the tool is still Range; after the second,
  measure mode is off

#### Scenario: [measure.lifetime#escape-drag] Escape cancels a drag
- **GIVEN** a game with no stands in the default view, the Ruler tool on, a ruler shown, and a
  new ruler drag in progress
- **WHEN** Escape is pressed, then the button is released
- **THEN** no ruler is shown and the tool is still Ruler

#### Scenario: [measure.lifetime#off] Turning measure mode off clears
- **GIVEN** a game with no stands in the default view, the Ruler tool on, and a ruler shown
- **WHEN** "Ruler" is clicked twice, and then "Range" is clicked
- **THEN** no ruler or ring is shown after any click

### Requirement: [measure.format] Distances read in tenths of the chosen unit
A distance label SHALL show the distance in the chosen unit rounded to the nearest tenth with
`Math.round` (halves up), always with one decimal: inches as the number followed by `"` (1 in =
25.4 mm), centimetres as the number followed by a space and `cm`, and MU (`pack.units`, 1 MU =
20 mm) as the number followed by a space and `MU`.

#### Scenario: [measure.format#values] Formatted distances
- **WHEN** 0, 89, 304.8 and 1000 mm are formatted
- **THEN** in Inches they read `0.0"`, `3.5"`, `12.0"` and `39.4"`
- **AND** in Centimetres they read `0.0 cm`, `8.9 cm`, `30.5 cm` and `100.0 cm`
- **AND** in MU they read `0.0 MU`, `4.5 MU`, `15.2 MU` and `50.0 MU`

### Requirement: [measure.units] The player picks inches or centimetres
A "Units" submenu in the toolbar's "Game" menu SHALL offer Inches and Centimetres, with the
current choice marked; the default is Inches. Changing the units SHALL relabel a shown
measurement at once. Elsewhere, the "Units" menu means this submenu.

#### Scenario: [measure.units#switch] Switching units relabels
- **GIVEN** no saved units choice, the default view of a game with a 25 × 25 mm rect stand `A`
  at (0, 0) and a round stand `B` 25 mm across at (114, 0), and a ruler from `A` to `B` (89 mm)
- **WHEN** the "Game" menu is opened, its "Units" submenu is opened, and Centimetres is chosen
- **THEN** Inches is marked when the submenu opens, and the label reads `3.5"`
- **AND** after the choice the label reads `8.9 cm`, and Centimetres is marked

### Requirement: [measure.units-storage] The units choice is remembered in this browser
The units choice SHALL be stored in the browser's `localStorage` under the key `wargaming.units`,
as JSON text of exactly `"in"` or `"cm"`, and restored on the next load. A missing value, or any
other text, means Inches.

#### Scenario: [measure.units-storage#format] Stored text and reload
- **WHEN** the player chooses Centimetres, then Inches, then Centimetres again, and the page is
  reloaded
- **THEN** `localStorage["wargaming.units"]` is exactly `"cm"`, then `"in"`, then `"cm"`, each
  including the double quotes
- **AND** after the reload Centimetres is marked

#### Scenario: [measure.units-storage#garbage] Unrecognised saved value
- **GIVEN** the saved units text is `"mm"`, and, separately, `cm` (no quotes)
- **WHEN** the app loads
- **THEN** each time Inches is marked
