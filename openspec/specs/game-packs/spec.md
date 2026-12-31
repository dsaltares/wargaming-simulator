# game-packs Specification

## Purpose

The game packs, Generic and Triumph!: what a pack holds, how a game is given one, and what the
app offers, hides and measures in for a game with each pack.

## Requirements

### Requirement: [pack.list] The packs
There SHALL be exactly two packs, in this order, each with an ID and a name: `generic`
"Generic" and `triumph` "Triumph!". Every game is played with one of them. "A Generic game"
and "a Triumph! game" mean a game with that pack. Where no pack is named, a requirement's
scenarios take place in a Generic game.

#### Scenario: [pack.list#order] The packs in order
- **WHEN** the packs are listed
- **THEN** they are `generic` "Generic" and `triumph` "Triumph!", in that order

### Requirement: [pack.data] A pack is data
A pack SHALL be plain data that a schema checks: its ID, name, units (chosen by the player, or
a fixed name and length in mm), table size presets, whether custom sizes are allowed, map
groups, dice kinds, terrain kinds, token kinds, bases, troop types, camps, its fewest and
most players, and whether it has formations, factions and wounds. Unknown fields, and IDs that aren't in the app's catalogues, are refused with
`invalid-shape` at the offending path.

#### Scenario: [pack.data#valid] Both packs are valid
- **WHEN** the two packs are encoded as JSON and decoded again
- **THEN** each decodes successfully and equals the original

#### Scenario: [pack.data#invalid] A bad pack
- **WHEN** the Triumph! pack's JSON is decoded with its first terrain kind replaced by
  `volcano`, and, separately, with an added field `"rules": 1`
- **THEN** each fails with the error code `invalid-shape`, at the paths `terrain.0` and `rules`

#### Scenario: [pack.data#troops] Each pack's troop types
- **WHEN** the two packs' troop types and bases are read
- **THEN** Generic has no troop types, and Triumph! has the 26 IDs of `troop.types#list`, in
  order, and no bases

#### Scenario: [pack.data#unknown-troop] An unknown troop type
- **WHEN** the Triumph! pack's JSON is decoded with its first troop type replaced by `ninjas`
- **THEN** it fails with the error code `invalid-shape` and the path `troops.0`

#### Scenario: [pack.data#camps] Each pack's camps
- **WHEN** the two packs' camps are read
- **THEN** Generic has none, and Triumph! has the four IDs of `camp.kinds#list`, in order

#### Scenario: [pack.data#unknown-camp] An unknown camp
- **WHEN** the Triumph! pack's JSON is decoded with its first camp replaced by `castle`
- **THEN** it fails with the error code `invalid-shape` and the path `camps.0`

#### Scenario: [pack.data#players] Each pack's players
- **WHEN** the two packs' players and factions are read
- **THEN** Generic allows 1 to 8 players and has no factions, and Triumph! allows 2 to 2 and has them

### Requirement: [pack.state] The game state names its pack
A Triumph! game's state SHALL have the field `game`, exactly `"triumph"`, after every other
field. A Generic game's state has no `game` field, so earlier files and autosaves are Generic
games. Any other value fails decoding with `invalid-shape` at `game`. No command changes a
game's pack, and every command applies in any game.

#### Scenario: [pack.state#json] A Triumph! game as JSON
- **WHEN** the default-game JSON of `state.model#example` with `,"game":"triumph"` added after
  `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [pack.state#invalid] Other values
- **WHEN** that JSON's `"triumph"` is replaced by `"chess"`, and then by `"generic"`, and each
  is decoded as a game state
- **THEN** each fails with the error code `invalid-shape` and the path `game`

#### Scenario: [pack.state#undo] Undo keeps the pack
- **GIVEN** a new Triumph! game in which one unit was added
- **WHEN** undo is done, then redo
- **THEN** the game is a Triumph! game after each

### Requirement: [pack.new-dialog] The "New game" dialog
"New game" SHALL open a dialog titled "New game" with a "Game" list of the packs' names in
order, starting at the current game's pack, and the buttons "Create" and "Cancel". "Create"
closes it and starts a new game with that pack (`file.new-game`). "Cancel" or Escape closes it
and changes nothing. `pack.new-dialog-setup` adds a checkbox for Triumph!.

#### Scenario: [pack.new-dialog#open] Opening the dialog
- **GIVEN** a new Generic game
- **WHEN** "New game" is chosen in the "Game" menu
- **THEN** the "New game" dialog is open, its "Game" list reads "Generic" and offers "Generic"
  and "Triumph!", in that order

#### Scenario: [pack.new-dialog#create] Starting a Triumph! game
- **GIVEN** the "New game" dialog open on a new Generic game
- **WHEN** "Triumph!" is chosen, "Set up the battle" is unchecked and "Create" is clicked
- **THEN** the dialog is closed and a new Triumph! game is shown (`pack.new-game`)
- **AND** when "New game" is chosen again, the "Game" list reads "Triumph!"

#### Scenario: [pack.new-dialog#cancel] Cancel keeps the game
- **GIVEN** the "New game" dialog open on a Generic game, with "Triumph!" chosen
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time, and the game state, history and selection are unchanged

### Requirement: [pack.new-game] A new Triumph! game
A new Triumph! game SHALL have a 960 × 640 mm table on the Grass mat, no terrain, stands,
units or rolls, and as its deployment the "Deployment zones" map (`deploy.triumph-zones`) with
new IDs. Creating one turns "Show deployment" on (`deploy.show`).

#### Scenario: [pack.new-game#state] The new game's state
- **WHEN** a new Triumph! game is created
- **THEN** its table is `{ width: 960, depth: 640, mat: "grass" }`, `terrain`, `stands`,
  `units` and `rolls` are empty, `game` is `triumph`, and its deployment holds the two zones and three lines
  of `deploy.triumph-zones#layout`
- **AND** the five IDs match `^[A-Za-z0-9_-]{21}$` and all differ

#### Scenario: [pack.new-game#shown] The deployment is shown
- **GIVEN** a Generic game with "Show deployment" unchecked
- **WHEN** a new Triumph! game is created from the "New game" dialog
- **THEN** "Show deployment" is checked, both zones are visible, and the camera has the initial
  overview of the 960 × 640 mm table (`camera.initial`)

### Requirement: [pack.follow] The app follows the game's pack
What the app offers SHALL follow the pack of the game it shows, at once, however that game
came to be shown: created, loaded from a file, or restored from the autosave.

#### Scenario: [pack.follow#load] Loading a game of the other pack
- **GIVEN** a Triumph! game that was saved, and then a new Generic game with units Centimetres
- **WHEN** the saved file is loaded
- **THEN** the "Game" menu has no "Units" submenu, and a 100 mm ruler reads `5.0 MU`
- **AND** after a new Generic game is created, "Units" is back with Centimetres marked

#### Scenario: [pack.follow#reload] Reloading a Triumph! game
- **GIVEN** the production app with a new Triumph! game
- **WHEN** the page is reloaded
- **THEN** the table is 960 × 640 mm and the "Game" menu has no "Units" submenu

### Requirement: [pack.units] Triumph! measures in MU
In a Triumph! game the chosen units (`measure.units`) SHALL be MU, 1 MU = 20 mm, wherever a
distance or size is shown, typed or snapped to. The "Units" submenu is hidden, and the
player's stored choice of inches or centimetres is unchanged.

#### Scenario: [pack.units#ruler] A ruler in MU
- **GIVEN** a new Triumph! game in the close view (focus (0, 0), distance 500 mm, yaw 0°,
  pitch 0°), and the Ruler tool on
- **WHEN** the left button is pressed over table point (−50, 0), moved to the one over (50, 0)
  and released
- **THEN** the ruler's label reads `5.0 MU`

#### Scenario: [pack.units#drag] The distance moved in MU
- **GIVEN** a Triumph! game with a unit whose 40 × 15 mm stand is at (0, 0), in the close view
- **WHEN** the stand is dragged with Shift held to the screen point over table point (0, 60),
  with the "Snap" toggle off and the button still held
- **THEN** the move label reads `3.0 MU`

#### Scenario: [pack.units#wheel] Shift wheels whole MU
- **GIVEN** a Triumph! game with a unit whose 40 × 15 mm stand is selected, its wheel handle
  dragged with Shift held
- **WHEN** the pointer's arc (`wheel.snap`) is 33 mm
- **THEN** the arc snaps to 40 mm, the stand is drawn turned by 57.3°, and the wheel label
  reads `2.0 MU`

#### Scenario: [pack.units#stored] The stored choice survives
- **GIVEN** `localStorage["wargaming.units"]` is `"cm"`
- **WHEN** a Triumph! game is created and the page is reloaded
- **THEN** `localStorage["wargaming.units"]` is still exactly `"cm"`

### Requirement: [pack.hidden] What a Triumph! game hides
A Triumph! game SHALL NOT show the "Units" submenu, "Group", "Reform…", "Remove a casualty",
"Remove casualties…" or "Ungroup", and the X key does nothing. "Edit unit" holds only
"Rename…" and "General" (`troop.menu`). `army.delete` changes what "Delete" does. Hidden items are absent, not disabled.
Where another requirement shows or binds something this capability hides or changes, it
holds for Generic games only.

#### Scenario: [pack.hidden#game-menu] The Game menu
- **GIVEN** a new Triumph! game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load
  game…", "Players…", "Armies…", "Table", "Theme" and "Home"

#### Scenario: [pack.hidden#edit-menu] The Edit menu
- **GIVEN** a Triumph! game with one unit, selected
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Clipboard", "Cut", "Copy", "Paste", the
  heading "Select", "Select all", "Deselect all", the heading "Unit", "Edit unit", "Player",
  "Take off the table", the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" is enabled and opens a submenu holding only "Rename…" and
  "General", in that order

#### Scenario: [pack.hidden#x-key] X removes nothing
- **GIVEN** a Triumph! game with one unit, selected, in the default view
- **WHEN** X is pressed, then Delete
- **THEN** no command is applied after X, and one `units.remove` after Delete

### Requirement: [pack.alt] Alt picks no single stands in Triumph!
In a Triumph! game, holding Alt SHALL change nothing about clicking, dragging or boxing
stands: each does what it does without Alt, so only units are selected and moved.

#### Scenario: [pack.alt#click-drag] Alt+click and Alt+drag
- **GIVEN** a Triumph! game with one unit whose 40 × 15 mm stand is at (0, 0), nothing
  selected, in the default view
- **WHEN** the stand is clicked with Alt held, and then left-dragged with Alt held from its
  centre to the screen point over table point (0, 100) and released
- **THEN** the selection is the unit after each, and exactly one command, a `units.move`, is
  applied

#### Scenario: [pack.alt#box] Alt+box
- **GIVEN** the game of `pack.alt#click-drag`, nothing selected
- **WHEN** a box is dragged with Alt held from the screen point over table point (-100, 100) to
  the one over (100, -100) and released
- **THEN** the selection is the unit

### Requirement: [pack.add-unit] Adding a unit in Triumph!
In a Triumph! game the "Add unit" dialog SHALL hold only Player (`player.add-field`); Troop
type, the pack's troop types by group, then its camps, starting at "Archers"; Stands, starting at 1; the checkbox
"First stand is the general", unchecked; and `troop.preview`. A camp has `camp.fields` instead.
Stands that isn't a whole number from 1 to 24 shows "Enter a whole number from 1 to 24." and
disables "Add". "Add" does `troop.add` or `camp.add`; "Cancel" or Escape adds nothing.

#### Scenario: [pack.add-unit#fields] The dialog's fields
- **GIVEN** a new Triumph! game
- **WHEN** "Add unit" is chosen
- **THEN** the dialog shows Player "Player 1", Troop type "Archers", Stands 1 and "First stand is the general"
  unchecked, and has no Name, Base, Formation, Files, Chain, Spread, Width
  or Depth field
- **AND** Troop type offers the 26 names of `troop.types#list`, in order, under the headings "Open
  order foot", "Close order foot", "Open order mounted" and "Close order mounted",
  and then the 4 names of `camp.kinds#list`, in order, under the heading "Camps"

#### Scenario: [pack.add-unit#add] Adding a stand
- **GIVEN** a new Triumph! game with the camera's focus at (0, -200)
- **WHEN** "Add unit" is chosen, Troop type is set to "Knights" and "Add" is clicked
- **THEN** exactly one `table.paste` is applied, adding "Knights" with the formation
  `{ type: "skirmish", chain: 25, spread: 229 }` and one stand with base
  `{ shape: "rect", width: 40, depth: 30 }` and troop `{ type: "knights" }` at (0, -200) facing 0
- **AND** the unit is the only selected unit

#### Scenario: [pack.add-unit#stands-range] Invalid numbers of stands
- **GIVEN** the "Add unit" dialog open on a new Triumph! game
- **WHEN** Stands is set to 0, then 25, then 1.5, then 24
- **THEN** "Enter a whole number from 1 to 24." is shown and "Add" is disabled for each of the
  first three, and neither for 24

#### Scenario: [pack.add-unit#cancel] Cancel adds nothing
- **GIVEN** the "Add unit" dialog open on a new Triumph! game with Stands set to 3
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied

### Requirement: [pack.dice] Triumph! rolls D6s only
In a Triumph! game the dice controls (`dice.controls`) SHALL offer only D6. When the game is
replaced by one with another pack, the controls return to their starting counts and target.

#### Scenario: [pack.dice#d6] Only the D6 row
- **GIVEN** a new Triumph! game
- **WHEN** the Dice panel is opened
- **THEN** it has "Fewer D6" and "More D6" and no such buttons for D3, Artillery or Scatter

#### Scenario: [pack.dice#reset] Counts don't carry over
- **GIVEN** a Generic game whose dice controls are set to 2 D6 and 1 Scatter with target "5+"
- **WHEN** a new Triumph! game is created and "Roll" is clicked
- **THEN** one `dice.roll` of a single D6 without a target is applied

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

### Requirement: [pack.table-setup] Table setup in Triumph!
In a Triumph! game the "Table setup" dialog SHALL offer the sizes "Triumph! (960 × 640 mm)"
and "Custom", and the deployments "Keep current" (as in `setup.dialog`), "None" and the maps of
the group "Triumph!". Custom sizes are numbers with at most one decimal from 15 to 180 MU;
others show "Enter a size from 15 to 180 MU." and disable "Apply".

#### Scenario: [pack.table-setup#options] What the dialog offers
- **GIVEN** a new Triumph! game
- **WHEN** "Setup…" is chosen in the "Table" menu
- **THEN** Size is "Triumph! (960 × 640 mm)" with Width 48.0 and Depth 32.0, and offers only
  that and "Custom"
- **AND** Deployment is "Keep current" and offers "Keep current", "None", and under "Triumph!"
  "Terrain boxes" and "Deployment zones"

#### Scenario: [pack.table-setup#custom] A custom size in MU
- **GIVEN** the "Table setup" dialog open on a new Triumph! game, with Size "Custom" and
  Deployment "None"
- **WHEN** Width is set to 14.9, then 180.1, then 60, and "Apply" is clicked
- **THEN** "Enter a size from 15 to 180 MU." shows for each bad Width, with "Apply" disabled
- **AND** after "Apply" the table is 1200 × 640 mm with no deployment

### Requirement: [pack.clipboard] The clipboard belongs to a pack
A clipboard copied in a game with one pack SHALL count as empty in a game with the other, so
"Paste" is disabled and Ctrl+V does nothing. The stored clipboard is kept, and works again in a
game with its own pack.

#### Scenario: [pack.clipboard#other-pack] Copied in Generic, not pasted in Triumph!
- **GIVEN** a new Generic game whose unit was copied
- **WHEN** a new Triumph! game is created, the "Edit" menu is opened and closed, and Ctrl+V is
  pressed
- **THEN** "Paste" is disabled and no command is applied
- **AND** after a new Generic game is created, "Paste" is enabled

#### Scenario: [pack.clipboard#same-pack] Between two Triumph! games
- **GIVEN** a Triumph! game whose unit "Spears" was copied
- **WHEN** a new Triumph! game is created and "Paste" is chosen
- **THEN** the game has one unit, named "Spears"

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

### Requirement: [pack.table-menu] The Table menu in Triumph!
In a Triumph! game the "Table" menu SHALL hold "Set up battle…" (`tgen.open`) and "Terrain card…"
(`card.dialog`) after "Setup…". Both are disabled unless the table is 960 × 640 mm, and "Set up battle…"
also when the game has fewer than two players. A Generic game has neither.

#### Scenario: [pack.table-menu#items] Both games' menus
- **WHEN** the "Table" menu is opened in a new Triumph! game, and in a new Generic game
- **THEN** the first three items are "Setup…", "Set up battle…" and "Terrain card…" in the first,
  all enabled, and the second has no "Set up battle…" or "Terrain card…"

#### Scenario: [pack.table-menu#size] Another table size
- **GIVEN** a Triumph! game on a 1200 × 640 mm table
- **WHEN** the "Table" menu is opened
- **THEN** "Set up battle…" and "Terrain card…" are disabled

### Requirement: [pack.new-dialog-setup] Setting up the battle of a new game
While "Game" is "Triumph!", the "New game" dialog SHALL have the checkbox "Set up the battle", checked each
time the dialog opens. When it is checked, "Create" also opens the "Set up battle" wizard (`tgen.open`) on
the new game. Where another scenario only says that a new Triumph! game is created, it is unchecked.

#### Scenario: [pack.new-dialog-setup#checked] Straight into the wizard
- **GIVEN** the "New game" dialog open on a Generic game
- **WHEN** "Triumph!" is chosen and "Create" is clicked
- **THEN** there was no "Set up the battle" while "Game" was "Generic", and it was checked after the choice
- **AND** a new Triumph! game is shown with the "Set up battle" wizard open at "Topography", and
  cancelling the wizard leaves that game as it was created

#### Scenario: [pack.new-dialog-setup#unchecked] Only the empty table
- **GIVEN** the "New game" dialog open on a Generic game, with "Triumph!" chosen
- **WHEN** "Set up the battle" is unchecked and "Create" is clicked, and "New game" is then chosen again
- **THEN** a new Triumph! game is shown with no dialog open, and in the reopened dialog the checkbox is
  checked

### Requirement: [pack.tokens] Each pack's tokens
A pack SHALL list the token kinds (`token.kinds`) its games offer, and say whether they offer Wounds. Generic
offers the first twelve kinds and Wounds; Triumph! offers the last four, `supported`, `screened`,
`garrisoned` and `moved`, and no Wounds. This decides only what the Tokens panel shows (`token.panel-rows`,
`token.panel-wounds`): a game with other tokens or wounds loads and is drawn as before.

#### Scenario: [pack.tokens#panels] Both games' panels
- **GIVEN** a new Generic game, and a Triumph! game with one "Spear", each with its unit selected
- **WHEN** the Tokens panel is opened in each
- **THEN** the first has rows from "Activated" to "Objective" and "Wounds", and none of the last four kinds
- **AND** the second has exactly the rows "Supported", "Screened", "Garrisoned" and "Moved", and no "Wounds"

#### Scenario: [pack.tokens#earlier] A Triumph! game with a generic token
- **GIVEN** a Triumph! game with one "Spear" that has `pinned` 1 and 2 wounds, selected
- **WHEN** the Tokens panel is opened, and then "Clear Pinned from all units" is clicked
- **THEN** the rows were "Pinned", "Supported", "Screened", "Garrisoned" and "Moved", with a "Wounds" row
  showing 2, and the "Pinned" row is gone after
