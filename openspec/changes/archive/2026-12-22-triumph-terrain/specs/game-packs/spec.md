## ADDED Requirements

### Requirement: [pack.terrain-sizes] Legal sizes of Triumph! areas
In a Triumph! game an area's Width and Depth SHALL be in MU, in these ranges with these starting
values: Small Ordinary, Width 4 to 8 (7.0) and Depth 4 to 6 (6.0); Large Ordinary, 6 to 12 (12.0)
and 6 to 8 (8.0); Small Edge, 6 to 12 (9.0) and 2 to 4 (3.0); Large Edge, 9 to 16 (12.0) and 3 to 6
(5.0). Outside them, "Enter a width from <min> to <max> MU." and "Enter a depth from <min> to <max>
MU." show and the confirm button is disabled.

#### Scenario: [pack.terrain-sizes#ranges] Each size's limits
- **GIVEN** a new Triumph! game with the "Woods" fields of the "Add terrain" dialog open
- **WHEN** Width is set to 8.1 with Small Ordinary, Depth to 5.9 with Large Ordinary, Width to 5.9
  with Small Edge, and Depth to 6.1 with Large Edge
- **THEN** the messages are, in turn, "Enter a width from 4 to 8 MU.", "Enter a depth from 6 to 8
  MU.", "Enter a width from 6 to 12 MU." and "Enter a depth from 3 to 6 MU.", with "Add" disabled

### Requirement: [pack.terrain-across] Irregular pieces are measured by their shape
In a Triumph! game an ordinary area's outline SHALL be at least 4 MU across in every direction when
Small and 6 MU when Large: the smallest distance between two parallel lines with the outline between
them. When Width and Depth are in range but the outline is narrower, "Irregular outlines are
narrower than their width and depth. This one must be at least 4 MU across." (or "6 MU") shows
under Depth and the confirm button is disabled.

#### Scenario: [pack.terrain-across#blob] An irregular marsh
- **GIVEN** a new Triumph! game with the "Marsh" fields open, Small, Ordinary and "Irregular 1"
- **WHEN** Width and Depth are 7 and 6, then 4 and 4, and then Outline is set to "Oval"
- **THEN** no message shows for the first, the outline being about 4.6 MU across; the message with
  "4 MU" shows for the second, about 2.9 MU across; and none shows for the oval

### Requirement: [pack.terrain-fields] The fields of a Triumph! area
In a Triumph! game an area's fields SHALL be Size ("Small", "Large"), Shape ("Ordinary", "Edge"),
Outline, Width, Depth and, for kinds of category `hill`, Height. An Edge area is a half oval and has
no Outline field; an Ordinary one offers the other five. A new piece starts Small, Ordinary, with
the kind's default outline, and Height 1.0, or 1.5 for a steep hill. Changing Size or Shape sets
Width and Depth to that choice's starting values.

#### Scenario: [pack.terrain-fields#edge] A large edge hill
- **GIVEN** a new Triumph! game with the camera's focus at (0, 200)
- **WHEN** "Steep hill" is clicked in the gallery, Size is set to "Large", Shape to "Edge", and "Add"
  is clicked
- **THEN** the fields read Small, Ordinary, "Oval", 7.0, 6.0 and 1.5 at first, then Width 12.0 and
  Depth 8.0, and then Width 12.0 and Depth 5.0 with no Outline field
- **AND** the piece added is a `steep-hill`, `half-oval` 240 × 100 mm and 30 mm tall, at (0, 270)
  facing 1800

### Requirement: [pack.terrain-edit] Editing a Triumph! area
In a Triumph! game "Edit terrain" SHALL show an area's fields as `pack.terrain-fields` says, filled
from the piece: Edge for a half oval, else Ordinary; Small when its size is legal as Small, else
Large. A size that isn't legal shows its messages at once.

#### Scenario: [pack.terrain-edit#sizes] Small, large and illegal
- **GIVEN** a Triumph! game with three oval `wood` pieces of 140 × 120, 200 × 160 and 305 × 203 mm
- **WHEN** each is selected and "Edit terrain" is clicked
- **THEN** Size reads "Small", "Large" and "Large", and the third shows "Enter a width from 6 to 12
  MU." and "Enter a depth from 6 to 8 MU.", with "Save" disabled

### Requirement: [pack.crest] Hills show their crest line
In a Triumph! game each piece of category `hill` SHALL be drawn with its crest line, named
`terrain-crest:<piece ID>`: a dark line 2 mm wide on the ground along the flat side of an edge hill,
or else along the longer of its width and depth through its centre (the width when equal), over the
part where the hill has its full height. Stands cover it. Generic games show none.

#### Scenario: [pack.crest#oval] A gentle hill's crest
- **GIVEN** a Triumph! game with an `oval` `hill` 240 × 160 mm, 20 mm tall, at (0, 0) facing 900
- **WHEN** the next frame is rendered
- **THEN** its crest line runs from (0, -90) to (0, 90) within 1 mm, at height 20 within 1 mm

#### Scenario: [pack.crest#generic] None in a Generic game
- **GIVEN** a Generic game with a `hill`
- **WHEN** the next frame is rendered
- **THEN** there is no object named `terrain-crest:<the hill's ID>`

## MODIFIED Requirements

### Requirement: [pack.terrain] Terrain in Triumph!
In a Triumph! game the "Add terrain" gallery SHALL offer only the 15 kinds of the scenario below,
in catalogue order, and only tabs that hold one of them. Wherever a kind's name and category are
shown, the game shows Triumph!'s name and type. A piece of any other kind already in a game keeps
its own, and is edited as in a Generic game.

#### Scenario: [pack.terrain#gallery] The gallery's tiles
- **GIVEN** a new Triumph! game
- **WHEN** "Add terrain" is chosen
- **THEN** the only tab is "Nature", and its tiles read, in order: "Gentle hill" Open, "Steep hill"
  Difficult, "Wooded hill" Difficult, "Woods" Difficult, "Ploughed field" Difficult, "Rough"
  Difficult, "Marsh" Difficult, "Dunes" Difficult, "Oasis" Difficult, "Village" Difficult, "Coast"
  Impassable, "Stream" Difficult, "Road" Open, "Small bridge" Open and "Ford" Open

#### Scenario: [pack.terrain#label] Hovering a hill
- **GIVEN** terrain mode on, the default view of a Triumph! game with a `hill` and a `pond`
- **WHEN** the pointer moves over the hill, and then over the pond
- **THEN** the label reads "Gentle hill · Open", and then "Pond · Water"

### Requirement: [pack.terrain-ranges] Terrain sizes in MU
In a Triumph! game, fields outside these ranges SHALL show these messages and disable the confirm
button: Width and Depth of an area, as in `pack.terrain-sizes`; Height, "Enter a height from 0.5
to 7.5 MU."; a stream's Width, "Enter a width from 1 to 2 MU."; a road's, "Enter a width from 0.5
to 1 MU."; a coast's Depth, "Enter a depth from 1.5 to 3 MU.". They start at 1.5 for a stream, 1.0
for a road and 2.0 for a coast. A coast's Edge offers only "Left" and "Right".

#### Scenario: [pack.terrain-ranges#hill] A hill in MU
- **GIVEN** a new Triumph! game with the "Gentle hill" fields of the "Add terrain" dialog open
- **WHEN** Height is set to 0.4, then 2, and "Add" is clicked
- **THEN** Height read 1.0 when the dialog opened, "Enter a height from 0.5 to 7.5 MU." shows for
  0.4 with "Add" disabled, and the hill added is 40 mm tall

#### Scenario: [pack.terrain-ranges#river] A river in MU
- **GIVEN** a new Triumph! game with the "Stream" fields of the "Add terrain" dialog open
- **WHEN** Width is set to 0.9, then 2.1, then 2, and "Draw" is clicked
- **THEN** Width read 1.5 when the dialog opened, "Enter a width from 1 to 2 MU." shows for each bad
  Width, and a river 40 mm wide is being drawn

#### Scenario: [pack.terrain-ranges#coast] A coast in MU
- **GIVEN** a new Triumph! game with the "Coast" fields of the "Add terrain" dialog open
- **WHEN** Edge is set to "Right", Depth to 1.4, then 3.1, then 3, and "Add" is clicked
- **THEN** "Enter a depth from 1.5 to 3 MU." shows for each bad Depth, and the coast added is
  `shore` 640 × 60 mm at (450, 0) facing 2700
