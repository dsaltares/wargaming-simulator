# terrain-tools Specification

## Purpose

How the player sets up terrain: terrain mode, picking pieces from the "Add terrain" gallery,
drawing paths, and selecting, moving, turning, resizing and deleting pieces.

## Requirements

### Requirement: [terrain-mode.toggle] Terrain mode is turned on and off
The toolbar's "Terrain" button, and the key in the physical T position, SHALL turn terrain mode
on or off. The button shows as pressed while it is on. The app starts with it off. The key does
nothing while a menu or dialog is open or a drag, turn or path drawing is in progress.

#### Scenario: [terrain-mode.toggle#button-key] Button and key
- **GIVEN** the app has loaded
- **WHEN** "Terrain" is clicked, then T is pressed, then T is pressed again
- **THEN** "Terrain" is pressed after the click, not pressed after the first T, and pressed after
  the second

### Requirement: [terrain-mode.switch] What turns terrain mode on and off
Turning terrain mode on SHALL clear the stand selection and turn measure mode off. Turning it
off clears the terrain selection and cancels a path drawing. Turning measure mode on, adding a
unit, loading a game and starting a new one turn terrain mode off.

#### Scenario: [terrain-mode.switch#measure] Measure and terrain exclude each other
- **GIVEN** a new game with its unit selected
- **WHEN** "Terrain" is clicked, then "Ruler" is clicked
- **THEN** after "Terrain", nothing is selected and measure mode is off; after "Ruler", terrain
  mode is off and the tool is Ruler

#### Scenario: [terrain-mode.switch#off-clears] Leaving terrain mode
- **GIVEN** terrain mode is on with a piece `W` selected
- **WHEN** "Terrain" is clicked, then clicked again
- **THEN** no piece is selected

### Requirement: [terrain-mode.exclusive] Terrain mode pauses stand tools
While terrain mode is on, the left button SHALL never select, move or turn a stand, nor start a
selection box (this takes precedence over `select.box`), and no stand shows its unit label; stands are drawn as usual and the pointer
passes through them to terrain. While it is off, terrain can't be picked, highlighted or
labelled. The camera controls work in both.

#### Scenario: [terrain-mode.exclusive#stand-below] A stand on a wood
- **GIVEN** terrain mode on, the default view of a game with a `wood` `W` oval 254 × 203 mm at
  (0, 0) and the new game's stand at (0, 0)
- **WHEN** the stand is clicked
- **THEN** `W` is the only selected piece and no unit is selected

#### Scenario: [terrain-mode.exclusive#off] Terrain can't be picked outside terrain mode
- **GIVEN** terrain mode off, the default view of a game with only a `wood` at (300, 0)
- **WHEN** the wood is clicked at (300, 0), then dragged from there to (400, 0)
- **THEN** no piece is selected, no command is applied, and the wood is at (300, 0)

### Requirement: [terrain-select.click] Clicking selects pieces
In terrain mode, a left click on a piece SHALL make it the only selected piece, and with Shift
held add it to or remove it from the selection. A click on empty table, or Escape with no
drag, turn, drawing, menu or dialog in progress, clears the selection. The piece clicked is the
one drawn nearest the camera under the pointer. Selecting applies no command.

#### Scenario: [terrain-select.click#topmost] A road over a field
- **GIVEN** terrain mode on, the default view of a game with a default `field` `F` at (0, 0),
  then a `road` `R` 51 mm wide at (0, 0) with the points (-300, 0) and (300, 0)
- **WHEN** (0, 0) is clicked, then (0, 60) is Shift+clicked, then empty table at (-600, 400) is
  clicked
- **THEN** `R` alone is selected, then `R` and `F`, then nothing

### Requirement: [terrain-select.highlight] Selected pieces are outlined
Each selected piece SHALL show the outline of its footprint, cut at the table's edges, on the
ground in the selection colour.

#### Scenario: [terrain-select.highlight#outline] A selected house
- **GIVEN** terrain mode on and a game with a `house` `H` at (100, 0) facing 900
- **WHEN** `H` is clicked
- **THEN** an outline of `H` is drawn spanning x 49 to 151 and y -76 to 76 within 0.5 mm

### Requirement: [terrain-select.all] Select all in terrain mode
In terrain mode, in place of `select.menu` and `select.all-keys`, "Select all" and Ctrl+A (Cmd+A
on macOS) SHALL select every piece, in `terrain` order, and are disabled or do nothing when there
is none; "Deselect all" clears the terrain selection. Units are never selected then.

#### Scenario: [terrain-select.all#all] Select all pieces
- **GIVEN** terrain mode on and a game with pieces `A` and `B` and the new game's unit
- **WHEN** Ctrl+A is pressed
- **THEN** `A` and `B` are selected and no unit is selected

### Requirement: [terrain-drag.move] Dragging moves the selected pieces
In terrain mode, pressing on a piece and moving the pointer SHALL drag the selected pieces,
selecting the pressed piece first if it isn't (only it, or added with Shift). They follow the
pointer as one group, held on the table as `terrain.move` says. Release applies one
`terrain.move` naming them, the offset rounded to whole mm. Escape, or an offset of (0, 0),
applies nothing.

#### Scenario: [terrain-drag.move#two] Drag two pieces
- **GIVEN** terrain mode on, the default view of a game with pieces `A` at (0, 0) and `B` at
  (200, 0), both selected
- **WHEN** `A` is dragged from (0, 0) to the screen point over (100, 50) and released
- **THEN** exactly one `terrain.move` by (100, 50) naming `A` and `B` is applied

#### Scenario: [terrain-drag.move#escape] Escape cancels a drag
- **GIVEN** terrain mode on, the default view of a game with a piece `A` at (0, 0)
- **WHEN** `A` is dragged to (100, 0), Escape is pressed, and the button is released
- **THEN** no command is applied and `A` is drawn at (0, 0)

### Requirement: [terrain-drag.cursor] The cursor over pieces
In terrain mode, outside a path drawing, the cursor SHALL be `grab` over a piece, `grabbing`
while dragging pieces, and the default cursor elsewhere.

#### Scenario: [terrain-drag.cursor#states] Cursor through a drag
- **GIVEN** terrain mode on, the default view of a game with a piece `A` at (0, 0)
- **WHEN** the pointer moves over `A`, presses and moves, then releases over empty table and
  moves on
- **THEN** the cursor is `grab`, then `grabbing`, then the default cursor

### Requirement: [terrain-turn.handle] A selected piece shows a rotate handle
In terrain mode with exactly one piece selected and no drag, a rotate handle SHALL be drawn on
the line from the piece's position along its facing, 15 mm beyond its footprint's farthest point
in that direction. Dragging it turns the piece as `rotate.drag` turns a stand, and release
applies one `terrain.rotate`.

#### Scenario: [terrain-turn.handle#house] Handle of a house
- **GIVEN** terrain mode on and a game with a `house` at (0, 0) facing 0 (152 × 102 mm)
- **WHEN** the house is clicked
- **THEN** a rotate handle is drawn centred at (0, 66) within 0.5 mm

### Requirement: [terrain-turn.keys] Q and E turn the selected piece
In terrain mode with exactly one piece selected and no drag, turn or drawing in progress, Q and
E (physical positions) SHALL apply one `terrain.rotate` turning it 15° counter-clockwise (Q) or
clockwise (E), or 1° with Shift held, per press or key repeat. They do nothing otherwise or
while a menu or dialog is open.

#### Scenario: [terrain-turn.keys#steps] Q, E and Shift
- **GIVEN** terrain mode on with one piece selected, facing 0
- **WHEN** E is pressed, then Q twice, then Shift+E
- **THEN** after each press one `terrain.rotate` has been applied and the piece faces 150, 0,
  3450 and 3460 in turn

### Requirement: [terrain-delete.selected] Deleting the selected pieces
In terrain mode, the "Delete" button and the Delete and Backspace keys SHALL apply one
`terrain.remove` naming every selected piece, which clears the selection. With no piece
selected the button is disabled and the keys do nothing; the keys also do nothing while a menu
or dialog is open or a drag, turn or drawing is in progress.

#### Scenario: [terrain-delete.selected#two] Delete two pieces
- **GIVEN** terrain mode on and a game with pieces `A`, `B` and `C`, `A` and `C` selected
- **WHEN** Delete is pressed
- **THEN** exactly one `terrain.remove` naming `A` and `C` is applied, only `B` is left, and
  nothing is selected

### Requirement: [terrain-label.hover] Hovering a piece shows its name and category
In terrain mode, while the pointer is over a piece and no drag, turn or drawing is in progress,
a label SHALL read "<name> · <category>" (`terrain.catalog`, `terrain.categories`), centred
over the piece's position on screen. It is hidden otherwise.

#### Scenario: [terrain-label.hover#watchtower] A watchtower
- **GIVEN** terrain mode on, the default view of a game with a `watchtower` at (0, 0)
- **WHEN** the pointer moves over it, then over empty table
- **THEN** the label reads "Watchtower · Building", then is hidden

### Requirement: [gallery.open] The "Add terrain" gallery
The "Add terrain" toolbar button SHALL turn terrain mode on and open an "Add terrain" dialog with
one tab per theme, Nature first. Each tab shows a tile per kind in catalogue order with its
thumbnail, name and category. "Cancel" or Escape closes it and adds nothing.

#### Scenario: [gallery.open#tabs] Tabs and tiles
- **GIVEN** a new game with terrain mode off
- **WHEN** "Add terrain" is clicked and the "Fantasy" tab is chosen
- **THEN** terrain mode is on, the tabs read "Nature", "Medieval", "Fantasy" and "Futuristic",
  and the tiles read "Wizard tower", "Standing stones", "Ruined temple", "Giant mushrooms" and
  "Crystal outcrop", each with its category and thumbnail

### Requirement: [gallery.place] Where a new piece goes
A piece added from the gallery SHALL go at the camera's focus, rounded to whole mm per axis and
moved onto the table if off it, facing 0, or, with a flat side, where `gallery.place-edge` or
`gallery.coast` says. It has a new ID, is added by one `terrain.add` and becomes the only selected
piece.

#### Scenario: [gallery.place#model] Add a house
- **GIVEN** a new game with the camera's focus at (200.4, -99.6)
- **WHEN** the "House" tile is clicked in the "Add terrain" dialog
- **THEN** the dialog closes and exactly one `terrain.add` is applied, adding a `house` at
  (200, -100) facing 0, which is the only selected piece

#### Scenario: [gallery.place#off-table] The focus off the table
- **GIVEN** a new game with the camera's focus at (1200, 700)
- **WHEN** a "Watchtower" is added from the gallery
- **THEN** it is at (914, 609)

### Requirement: [gallery.area] Adding an area asks for its size
Clicking an area tile other than Coast SHALL show its fields, filled with the kind's default size:
Outline ("Oval", "Rounded rectangle", "Irregular 1", "Irregular 2", "Irregular 3", "Half oval"),
Width and Depth, and, for kinds of category `hill`, Height, in the chosen units
(`measure.units`) with one decimal. "Add" adds the area (`gallery.place`); "Back" returns to the
tiles.

#### Scenario: [gallery.area#hill] Add a hill in inches
- **GIVEN** the units are inches and the "Add terrain" dialog is open
- **WHEN** the "Hill" tile is clicked
- **THEN** the fields read Outline "Oval", Width 12.0, Depth 8.0 and Height 1.5
- **AND** after Width is set to 18 and "Add" is clicked, the hill added is oval, 457 × 203 mm,
  38 mm tall

### Requirement: [gallery.path] Adding a path asks for its width, then draws it
Clicking a path tile SHALL show a Width field, filled with the kind's default width in the chosen
units with one decimal, and a "Draw" button, which closes the dialog and starts drawing that
path with that width (`path-draw.points`).

#### Scenario: [gallery.path#river] Start a river in centimetres
- **GIVEN** the units are centimetres and the "Add terrain" dialog is open
- **WHEN** the "River" tile is clicked, Width is set to 15, and "Draw" is clicked
- **THEN** the field read 10.2 before the change, the dialog is closed, and a river 150 mm wide
  is being drawn

### Requirement: [terrain-form.validation] Invalid terrain fields
Sizes are converted to whole mm with `Math.round` (1 in = 25.4 mm). A field that is not a
number with at most one decimal in its range SHALL show its message and disable the confirm
button: Width and Depth of an area, "Enter a size from 2 to 48 in." (or "5 to 120 cm."); Height,
"Enter a height from 0.4 to 6 in." (or "1 to 15 cm."); a path's Width, "Enter a width from 0.4
to 12 in." (or "1 to 30 cm.").

#### Scenario: [terrain-form.validation#ranges] Out-of-range hill fields
- **GIVEN** the units are inches and the hill fields of the "Add terrain" dialog
- **WHEN** Width is set to 1.9, then 48.1, then 2.55, then 2, and Height is set to 7
- **THEN** "Enter a size from 2 to 48 in." shows for each bad Width, "Enter a height from 0.4 to
  6 in." for the Height, and "Add" is disabled while any is shown

### Requirement: [path-draw.points] Drawing a path's points
While a path is being drawn, each left click SHALL add the table point under the pointer, rounded
to whole mm and moved onto the table if off it, unless it is within 5 mm of the last point or
the path has 100 points. Backspace removes the last point. The path so far and a line to the
pointer are drawn, and a hint reads "Click to add points. Double-click or press Enter to finish.
Esc cancels." The camera controls still work and no piece is selected by a click.

#### Scenario: [path-draw.points#backspace] Add and remove points
- **GIVEN** a river being drawn, in the default view
- **WHEN** (-300, 0), (-298, 3), (0, 100) and (300, 0) are clicked, and Backspace is pressed
- **THEN** the path's points are (-300, 0) and (0, 100)

### Requirement: [path-draw.finish] Finishing or cancelling a path
A double-click (adding its point once) or Enter SHALL finish a path of at least 2 points: one
`terrain.add` adds it, at the mean of its points rounded to whole mm, facing 0, its points
relative to that, and it becomes the only selected piece. Enter with fewer points does nothing.
Escape, or turning terrain mode off, cancels it and adds nothing.

#### Scenario: [path-draw.finish#river] Finish a river
- **GIVEN** a river 102 mm wide being drawn, in the default view, with the points (-300, 0) and
  (0, 100)
- **WHEN** (300, 1) is double-clicked
- **THEN** exactly one `terrain.add` adds a `river` at (0, 34) facing 0, width 102, with the points
  (-300, -34), (0, 66) and (300, -33), and it is the only selected piece

#### Scenario: [path-draw.finish#escape] Escape cancels
- **GIVEN** a river being drawn with 3 points
- **WHEN** Escape is pressed
- **THEN** no command is applied, nothing is being drawn, and terrain mode is still on

### Requirement: [terrain-edit.dialog] Editing an area's or a path's size
The "Edit terrain" toolbar button SHALL be enabled in terrain mode when exactly one area or path
is selected. It opens an "Edit terrain" dialog with the fields of `gallery.area` or
`gallery.path`, or only Depth for a coast, filled with the piece's size. "Save" applies one
`terrain.resize` if a value changed and nothing otherwise; "Cancel" or Escape changes nothing.

#### Scenario: [terrain-edit.dialog#hill] Make a hill taller
- **GIVEN** the units are inches, terrain mode on, and a selected oval hill 305 × 203 mm, 38 mm
  tall
- **WHEN** "Edit terrain" is clicked, Height is set to 3, and "Save" is clicked
- **THEN** exactly one `terrain.resize` is applied, and the hill is oval, 305 × 203 mm, 76 mm
  tall

#### Scenario: [terrain-edit.dialog#model] Disabled for a model
- **GIVEN** terrain mode on with one `house` selected
- **WHEN** the toolbar is shown
- **THEN** "Edit terrain" is disabled

#### Scenario: [terrain-edit.dialog#coast] A deeper coast
- **GIVEN** a Triumph! game, terrain mode on, with a selected `coast` 640 × 40 mm at (-460, 0)
  facing 900
- **WHEN** "Edit terrain" is clicked, Depth is set to 3 and "Save" is clicked
- **THEN** the dialog's only field was Depth, reading 2.0, and the coast is 640 × 60 mm at (-450, 0)

### Requirement: [gallery.place-edge] Where an edge piece goes
A half oval added from the gallery SHALL lie on the table edge nearest the camera's focus
(`terrain.edge-place`), ties going to the near, left, far, then right edge. Along that edge its
centre is at the focus, rounded to whole mm, moved as little as needed for its flat side to be on
the table, or at the edge's middle when the side is longer than the edge.

#### Scenario: [gallery.place-edge#far] Nearest the far edge
- **GIVEN** a new Triumph! game with the camera's focus at (-300, 290)
- **WHEN** a half oval "Marsh" 240 × 100 mm is added from the gallery
- **THEN** it is at (-300, 270) facing 1800

#### Scenario: [gallery.place-edge#corner] Near a corner
- **GIVEN** a new Triumph! game with the camera's focus at (-470, 250)
- **WHEN** a half oval "Marsh" 240 × 100 mm is added from the gallery
- **THEN** it is at (-430, 200) facing 900

### Requirement: [gallery.coast] Adding a coast
Clicking the "Coast" tile SHALL show Edge, with "Left", "Right", "Far" and "Near", starting at
"Left", and Depth, the kind's default in the chosen units with one decimal, from 0.8 to 12 in. or 2
to 30 cm; else "Enter a depth from 0.8 to 12 in." (or "2 to 30 cm.") shows and "Add" is disabled.
"Add" adds a coast as wide as that edge is long, lying on it (`terrain.edge-place`).

#### Scenario: [gallery.coast#far] A coast along the far edge
- **GIVEN** a new Generic game in inches with the "Coast" fields open
- **WHEN** Edge is set to "Far", Depth to 0.7, then 4, and "Add" is clicked
- **THEN** the message showed for 0.7, and one `terrain.add` adds a `coast`, `shore` 1829 × 102 mm,
  at (0, 559) facing 1800, which is the only selected piece

### Requirement: [terrain-drag.edge] A dragged edge piece snaps to its edge
While exactly one piece is dragged, snapping is on (`snap.toggle`) and the piece has a flat side and
the facing of a table edge (`terrain.edge-place`), its centre SHALL be drawn and dropped at the
distance from that edge that lies on it, when the pointer would leave it within 10 mm of that
distance. It moves freely along the edge.

#### Scenario: [terrain-drag.edge#snap] Dragging along the left edge
- **GIVEN** terrain mode on, a Triumph! game with a `half-oval` `marsh` 240 × 100 mm at (-430, 0)
  facing 900, and the "Snap" toggle on
- **WHEN** it is dragged by (8, 60) and released, and then by (11, 0) and released
- **THEN** one `terrain.move` by (0, 60) is applied, then one by (11, 0)

#### Scenario: [terrain-drag.edge#off] Snapping off
- **GIVEN** the game of `terrain-drag.edge#snap` with the "Snap" toggle off
- **WHEN** the piece is dragged by (8, 60) and released
- **THEN** one `terrain.move` by (8, 60) is applied
