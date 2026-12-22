## ADDED Requirements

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

## MODIFIED Requirements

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
