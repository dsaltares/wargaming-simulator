## ADDED Requirements

### Requirement: [terrain.flat-side] Outlines with a flat side
Two outlines have a flat side, on the line y = -depth / 2 at facing 0. `half-oval` SHALL be the
upper half of the ellipse of half-axes width / 2 and depth centred on that line's middle. `shore`
SHALL be bounded by that line, both ends x = ±width / 2 and the front y = depth / 2 - (depth / 8)
× (1 - cos(2π × n × (x / width + 1 / 2))), with n = max(1, Math.round(width / 160)). A `coast` is
always a `shore` and no other kind is; else decoding fails with `invalid-shape` at `size.outline`.

#### Scenario: [terrain.flat-side#half-oval] A half oval
- **GIVEN** a `half-oval` 240 × 100 mm piece at (0, 0) facing 0
- **WHEN** its outline is computed
- **THEN** it spans x -120 to 120 and y -50 to 50 within 0.1 mm, (110, -49) and (0, 49) are inside,
  and (110, 0) and (0, -51) are outside

#### Scenario: [terrain.flat-side#shore] A coast's front
- **GIVEN** a `coast` 640 × 60 mm at (0, 0) facing 0
- **WHEN** its outline is computed
- **THEN** it is 60 mm deep at x = -320, -160, 0, 160 and 320 and 45 mm deep at x = -240, -80, 80
  and 240, each within 0.1 mm

#### Scenario: [terrain.flat-side#kinds] A shore is a coast
- **WHEN** a `marsh` with the outline `shore` and a `coast` with the outline `oval` are decoded
- **THEN** both fail with the error code `invalid-shape` and the path `size.outline`

### Requirement: [terrain.edge-place] Lying on a table edge
A piece with a flat side lies on a table edge when that side is on the edge and the rest is on the
table. Its facing SHALL then be 0 on the near edge (y = -depth / 2 of the table), 900 on the left
one (x = -width / 2), 1800 on the far one and 2700 on the right one, and its centre half its depth
from the edge, rounded to whole mm towards the edge.

#### Scenario: [terrain.edge-place#four] The four edges
- **GIVEN** a 960 × 640 mm table and a `half-oval` 240 × 100 mm piece
- **WHEN** it is laid on the middle of the near, left, far and right edges
- **THEN** it is at (0, -270) facing 0, (-430, 0) facing 900, (0, 270) facing 1800 and (430, 0)
  facing 2700

#### Scenario: [terrain.edge-place#odd] Half millimetres
- **GIVEN** a 960 × 640 mm table and a `half-oval` 180 × 65 mm piece
- **WHEN** it is laid on the middle of the near and right edges
- **THEN** it is at (0, -288) facing 0 and (448, 0) facing 2700

### Requirement: [terrain.resize-flat] Resizing keeps a flat side in place
When `terrain.resize` changes the depth of a piece whose old and new outlines both have a flat side,
it SHALL move the piece along its facing so that the flat side stays on its line: by half the
change in depth, each coordinate rounded to whole mm (`Math.round`), and moved onto the table if
off it.

#### Scenario: [terrain.resize-flat#deeper] A deeper edge wood
- **GIVEN** a Triumph! game with a `wood`, `half-oval` 180 × 60 mm, at (-450, 0) facing 900
- **WHEN** it is resized to `{ type: "area", outline: "half-oval", width: 240, depth: 100 }`
- **THEN** it is 240 × 100 mm at (-430, 0) facing 900

#### Scenario: [terrain.resize-flat#rounder] From a half oval to an oval
- **GIVEN** the game of `terrain.resize-flat#deeper` before the resize
- **WHEN** the wood is resized to `{ type: "area", outline: "oval", width: 140, depth: 120 }`
- **THEN** it is still at (-450, 0)

## MODIFIED Requirements

### Requirement: [terrain.size] Area, path and model sizes
An area's size SHALL be `{ type: "area", outline, width, depth, height? }`: an outline of
`terrain.outline`, width and depth 20–3600 mm, and a height 10–152 mm that kinds of category
`hill` must have and others must not. A path's is `{ type: "path", width, points }`: width
10–305 mm, and 2–100 points `{ x, y }`, offsets in mm from the position at facing 0, no two in a
row equal. A model's is `{ type: "model" }`; its footprint comes from its kind.

#### Scenario: [terrain.size#path] A river as JSON
- **WHEN** the text
  `{"id":"R1verXq8_Pw3rTz-k7Ld5","kind":"river","position":{"x":0,"y":0},"facing":0,"size":{"type":"path","width":102,"points":[{"x":-600,"y":-100},{"x":0,"y":50},{"x":600,"y":-20}]}}`
  is decoded as a terrain piece and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [terrain.size#hill-height] Only hills have a height
- **WHEN** a `hill` piece whose size has no `height` is decoded, and a `wood` piece whose size
  has `"height":40` is decoded
- **THEN** the first fails with `invalid-shape` at `size.height`, and so does the second

#### Scenario: [terrain.size#ranges] Sizes out of range
- **WHEN** pieces are decoded with an area width of 19, an area depth of 3601, a hill height of
  153, a path width of 9, a path with 1 point, and a path whose 2nd and 3rd points are equal
- **THEN** each fails with `invalid-shape`, at `size.width`, `size.depth`, `size.height`,
  `size.width`, `size.points` and `size.points.2`

### Requirement: [terrain.catalog] The catalogue
The catalogue SHALL hold exactly the 42 kinds of the scenarios below, in four themes in this
order: Nature, Medieval, Fantasy, Futuristic, each kind with an ID, a name, a type, a category
and, for areas and paths, a default size, or, for models, a fixed footprint (width across the
facing × depth along it). Sizes are in mm. Defaults are round inches.

#### Scenario: [terrain.catalog#nature] Nature
- **WHEN** the Nature theme is listed
- **THEN** it holds, in order (ID, name, type, category, size):
  - `hill` "Hill", area, hill, oval 305 × 203, height 38
  - `steep-hill` "Steep hill", area, hill, oval 254 × 203, height 51
  - `wooded-hill` "Wooded hill", area, hill, oval 254 × 203, height 38
  - `wood` "Wood", area, wood, oval 254 × 203
  - `field` "Field", area, field, rounded-rect 254 × 152
  - `rough` "Rough ground", area, rough, blob-1 203 × 152
  - `marsh` "Marsh", area, rough, blob-1 254 × 203
  - `dunes` "Dunes", area, rough, blob-3 254 × 203
  - `oasis` "Oasis", area, water, oval 203 × 152
  - `village` "Village", area, building, rounded-rect 254 × 203
  - `rocks` "Rocky outcrop", area, impassable, blob-2 152 × 127
  - `pond` "Pond", area, water, oval 203 × 152
  - `coast` "Coast", area, water, shore, depth 51 and the width of its table edge (`gallery.coast`)
  - `river` "River", path, water, width 102
  - `road` "Road", path, road, width 51
  - `fence` "Wooden fence", path, obstacle, width 13
  - `hedge` "Hedge", path, obstacle, width 25
  - `stone-wall` "Stone wall", path, obstacle, width 18
  - `bridge-short` "Short bridge", model, road, 64 × 127
  - `bridge-long` "Long bridge", model, road, 64 × 229
  - `bridge-small` "Small bridge", model, road, 20 × 60
  - `ford` "Ford", model, road, 20 × 60
  - `house` "House", model, building, 152 × 102
  - `barn` "Barn", model, building, 203 × 127

#### Scenario: [terrain.catalog#medieval] Medieval
- **WHEN** the Medieval theme is listed
- **THEN** it holds, in order: `cottage` "Cottage", model, building, 127 × 89; `chapel`
  "Chapel", model, building, 127 × 229; `watchtower` "Watchtower", model, building, 76 × 76;
  `castle-wall` "Castle wall", model, obstacle, 203 × 38; `gatehouse` "Gatehouse", model,
  building, 152 × 102; `well` "Well", model, obstacle, 38 × 38; `ruined-wall` "Ruined wall",
  model, obstacle, 152 × 25

#### Scenario: [terrain.catalog#fantasy] Fantasy
- **WHEN** the Fantasy theme is listed
- **THEN** it holds, in order: `wizard-tower` "Wizard tower", model, building, 102 × 102;
  `standing-stones` "Standing stones", model, impassable, 152 × 152; `ruined-temple` "Ruined
  temple", model, building, 203 × 152; `mushroom-grove` "Giant mushrooms", area, wood, blob-3
  203 × 203; `crystals` "Crystal outcrop", model, impassable, 127 × 102

#### Scenario: [terrain.catalog#futuristic] Futuristic
- **WHEN** the Futuristic theme is listed
- **THEN** it holds, in order: `bunker` "Bunker", model, building, 152 × 127; `containers`
  "Cargo containers", model, obstacle, 127 × 51; `comms-tower` "Comms tower", model, building,
  64 × 64; `landing-pad` "Landing pad", model, road, 203 × 203; `pipeline` "Pipeline", path,
  obstacle, width 25; `barricade` "Barricade", model, obstacle, 127 × 25

### Requirement: [terrain.outline] Area outlines
An area's outline SHALL be one of `oval`, the ellipse filling width × depth; `rounded-rect`, the
width × depth rectangle with corners rounded to a radius of 0.2 × min(width, depth); `blob-1` to
`blob-3`; or one of `terrain.flat-side`. A blob is the closed polygon through 8 points, point k at
angle k × 45° counter-clockwise from +x at facing 0, at r_k × (width / 2, depth / 2) along it,
smoothed by 3 rounds of Chaikin corner cutting (new points at 1/4 and 3/4 of each edge).

#### Scenario: [terrain.outline#blobs] The blob radii
- **WHEN** the blobs' factors r_0 to r_7 are listed
- **THEN** `blob-1` has 1.0, 0.8, 0.95, 0.7, 1.0, 0.85, 0.9, 0.75; `blob-2` has 0.9, 1.0, 0.7,
  0.85, 1.0, 0.65, 0.95, 0.8; and `blob-3` has 1.0, 0.7, 0.9, 1.0, 0.75, 0.95, 0.7, 0.9

#### Scenario: [terrain.outline#rounded-rect] A rounded rectangle's corner
- **GIVEN** a `rounded-rect` 254 × 152 mm piece at (0, 0) facing 0
- **WHEN** its outline is computed
- **THEN** it spans x -127 to 127 and y -76 to 76, and the point (127, 76) is outside it while
  (96.6, 45.6) is inside

### Requirement: [terrain.resize] Resizing a piece
The `terrain.resize` command `{ terrainId, size }` SHALL replace an area's size with another
area size, or a path's width, with `size` `{ type: "path", width }`, keeping its points. The
position stays, save as `terrain.resize-flat` says. It fails with `terrain-not-found` for an
unknown piece, with `not-resizable` for a model, and with `invalid-size` when the size's type
isn't the piece's or breaks `terrain.size`.

#### Scenario: [terrain.resize#hill] A bigger, taller hill
- **GIVEN** a game with a `hill` `H`, oval 305 × 203 mm, height 38
- **WHEN** `H` is resized to `{ type: "area", outline: "blob-2", width: 400, depth: 300,
  height: 76 }`
- **THEN** `H` is a `blob-2` 400 × 300 mm hill, 76 mm tall, at the same position and facing

#### Scenario: [terrain.resize#river] A wider river
- **GIVEN** a game with the river of `terrain.size#path` as piece `R`
- **WHEN** `R` is resized to `{ type: "path", width: 152 }`
- **THEN** `R`'s width is 152 and its points are unchanged

#### Scenario: [terrain.resize#errors] Resizing what can't be resized
- **GIVEN** a game with a `house` `H` and a `wood` `W`
- **WHEN** `H` is resized to an area size, `W` to a path size, and `W` to an area size with
  `height` 40
- **THEN** they fail with `not-resizable`, `invalid-size` and `invalid-size`

### Requirement: [ground.height] Hills raise the ground
The ground height SHALL be, at each table point, the highest of 0 and the height there of each
hill (a piece of category `hill`). A hill's height at a point inside its outline is h × min(1, d /
r), where h is its height, d the point's distance to the outline's edge, not counting a flat side,
and r = min(1.5 × h, 0.25 × min(width, depth)) its slope run; outside the outline it is 0. So a
hill has a flat top and straight slopes, and is cut off at a flat side.

#### Scenario: [ground.height#profile] Across a round hill
- **GIVEN** a game with only an `oval` `hill` 400 × 400 mm, height 40, at (0, 0)
- **WHEN** the ground height is read at (0, 0), (0, 140), (0, 170), (0, 200) and (0, 250)
- **THEN** it is 40, 40, 20, 0 and 0, each within 0.01 mm

#### Scenario: [ground.height#stacked] A small hill on a big one
- **GIVEN** the hill of `ground.height#profile` and an `oval` `hill` 100 × 100 mm, height 80, at
  (0, 0)
- **WHEN** the ground height is read at (0, 0), (0, 40) and (0, 100)
- **THEN** it is 80, 40 and 40, each within 0.01 mm

#### Scenario: [ground.height#flat-side] A hill against the edge
- **GIVEN** a game with only a `half-oval` `hill` 400 × 200 mm, height 40, at (0, 0) facing 0
- **WHEN** the ground height is read at (0, -99), (0, 40), (0, 75) and (0, -101)
- **THEN** it is 40, 40, 20 and 0, each within 0.1 mm

### Requirement: [terrain.looks] What each kind looks like
Areas and paths SHALL be generated: their scattered items (trees, rocks, mushrooms, crop rows)
are placed from a generator seeded by the piece's ID, so a piece looks the same on every load
and in every browser, and changes only when its size does. Models are the kind's 3D model.

#### Scenario: [terrain.looks#seeded] The same wood twice
- **GIVEN** a `wood` piece with ID `W00dXq8_Pw3rTz-k7Ld5A`, oval 254 × 203 mm
- **WHEN** its scatter is generated twice
- **THEN** both give the same items at the same positions, sizes and turns

#### Scenario: [terrain.looks#kinds] Looks per kind
- **WHEN** each kind is drawn
- **THEN** it looks like this:
  - `hill`: the mat over a flat top and sloped sides
  - `steep-hill`: the mat over a flat top, and sides of bare rock with one stone per 1,500 mm² of
    outline, 3–10 mm across
  - `wooded-hill`: a `hill` with a `wood`'s trees on it
  - `wood`: a forest-floor base with one tree per 2,500 mm² of outline (at least 1),
    deciduous and conifer mixed, 40–70 mm tall, at least 10 mm inside the outline
  - `field`: a soil base with crop rows along the facing every 15 mm
  - `rough`: a darker earth base with one stone per 1,500 mm², 3–10 mm across
  - `marsh`: a dark wet base with one pool or clump of reeds per 1,000 mm², reeds 10–25 mm tall
  - `dunes`: a sand base with one crescent mound per 2,000 mm², 5–12 mm tall
  - `oasis`: a sand base with a pool in the middle, the outline at 0.45 of its size, and one palm
    per 2,000 mm² around it, 40–70 mm tall
  - `village`: a packed-earth base with one house per 4,000 mm² (at least 1), each 30–40 mm wide,
    their centres at least 45 mm apart and 20 mm inside the outline
  - `rocks`: rock masses 20–60 mm tall filling the outline
  - `pond`: a water surface with a 5 mm earth bank
  - `coast`: a water surface with a 5 mm sand bank along its shore, and none on its other sides
  - `mushroom-grove`: a mossy base with one giant mushroom per 3,000 mm², 30–80 mm tall
  - `river`: a water surface with 5 mm banks; `road`: a packed-earth strip
  - `fence`: posts every 40 mm with two rails, 25 mm tall; `hedge`: a green hedge 30 mm tall;
    `stone-wall`: dry stone 20 mm tall; `pipeline`: two pipes on supports, 30 mm tall
  - every model kind: its 3D model (`terrain.models`)
