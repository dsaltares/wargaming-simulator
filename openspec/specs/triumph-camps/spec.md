# triumph-camps Specification

## Purpose

The camps of Triumph!: their kinds, how a stand is one, how the app adds one of a chosen size, and
the art that shows them.

## Requirements

### Requirement: [camp.kinds] The kinds of camp
There SHALL be exactly four kinds of camp, in this order, each with an ID and a name: `camp`
"Camp", `fortified-camp` "Fortified Camp", `pack-camels` "Pack Trains (camels)" and
`pack-donkeys` "Pack Trains (donkeys)".

#### Scenario: [camp.kinds#list] The kinds in order
- **WHEN** the kinds of camp are listed
- **THEN** they are `camp` "Camp", `fortified-camp` "Fortified Camp", `pack-camels` "Pack Trains
  (camels)" and `pack-donkeys` "Pack Trains (donkeys)", in that order

### Requirement: [camp.state] A stand's camp
A stand that is a camp SHALL have the field `camp`, its last, holding the ID of its kind
(`camp.kinds`). Any other stand has no `camp` field. A stand has no more than one of `troop` and
`camp`. Decoding text that breaks this fails with `invalid-shape` at the stand's `camp`. The
stand's base isn't checked, nor the number of camps in a game.

#### Scenario: [camp.state#json] A camp as JSON
- **WHEN** the default-game JSON of `state.model#example` with `,"camp":"fortified-camp"` added
  after the stand's `facing` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [camp.state#invalid] Invalid camps
- **WHEN** that JSON is decoded as a game state with each of these after the stand's `facing`
  instead: `,"camp":"castle"`, `,"camp":true` and `,"troop":{"type":"spear"},"camp":"camp"`
- **THEN** each fails with the error code `invalid-shape` and the path `stands.0.camp`

#### Scenario: [camp.state#not-general] A camp can't be the general
- **GIVEN** a Triumph! game whose only stand has the camp `camp`
- **WHEN** `stand.set-general` with `true` is applied to the stand
- **THEN** it returns the error code `no-troop` and the game is unchanged

### Requirement: [camp.follow] A camp stays a camp
Every command SHALL keep a stand's `camp` on that stand, wherever it moves or turns. A copy of the
stand (`clip.copy`, `clip.paste`) has the same `camp`.

#### Scenario: [camp.follow#paste] Moved, turned and pasted
- **GIVEN** a Triumph! game with one unit, "Camp", whose 80 × 40 mm stand at (0, 0) has the camp
  `camp`
- **WHEN** the unit is moved by (100, 0) and turned to facing 900, then copied and pasted
- **THEN** both stands have the camp `camp`, and the pasted unit is named "Camp 2"

### Requirement: [camp.fields] The fields of a camp
While a camp is chosen in Troop type, the Triumph! "Add unit" dialog SHALL show Width and Depth,
in MU and starting at 4.0 and 2.0, in place of Stands and "First stand is the general". Each is a
number with at most one decimal: Width from 4 to 16, else "Enter a width from 4 to 16 MU.", and
Depth from 1 to 4, else "Enter a depth from 1 to 4 MU.". "Add" is disabled while a message shows.
Changing Troop type keeps what was typed in every field.

#### Scenario: [camp.fields#swap] The fields follow the choice
- **GIVEN** the "Add unit" dialog open on a new Triumph! game with Stands set to 30
- **WHEN** Troop type is set to "Fortified Camp", and then to "Spear"
- **THEN** with "Fortified Camp" the dialog shows Width 4.0 and Depth 2.0, no Stands field and no
  "First stand is the general", and "Add" is enabled
- **AND** with "Spear" it shows Stands 30 with its message and no Width or Depth, and "Add" is
  disabled

#### Scenario: [camp.fields#ranges] Sizes the rules don't allow
- **GIVEN** the "Add unit" dialog open on a new Triumph! game with Troop type "Camp"
- **WHEN** Width is set to 3.9, then 16.1, then 5.25, then 16, and then Depth to 0.9, then 4.1,
  then 1
- **THEN** "Enter a width from 4 to 16 MU." shows for each of the first three widths and "Enter a
  depth from 1 to 4 MU." for each of the first two depths, with "Add" disabled for each
- **AND** no message shows for Width 16 with Depth 2.0, nor with Depth 1, and "Add" is enabled

### Requirement: [camp.add] Adding a camp
"Add" with a camp chosen SHALL apply one `table.paste` adding one skirmish unit with `chain` 25
and `spread` 229, named after the kind, made free as `clip.names` says. It holds one stand with
the kind's `camp`, no `troop`, and a rect base of the typed Width and Depth in whole mm (1 MU = 20
mm). The new unit becomes the only selection.

#### Scenario: [camp.add#sized] A sized camp
- **GIVEN** a new Triumph! game with the camera's focus at (0, -300)
- **WHEN** "Add unit" is chosen, Troop type is set to "Fortified Camp", Width to 7.5, Depth to 2
  and "Add" is clicked
- **THEN** exactly one `table.paste` is applied, adding the unit "Fortified Camp" with the
  formation `{ type: "skirmish", chain: 25, spread: 229 }` and one stand with the base
  `{ shape: "rect", width: 150, depth: 40 }` and the camp `fortified-camp`, and no `troop` field,
  at (0, -300) facing 0
- **AND** the unit is the only selection, and one undo gives back the game without units

#### Scenario: [camp.add#names] A second camp
- **GIVEN** a Triumph! game whose only unit is named "Camp"
- **WHEN** a "Camp" is added
- **THEN** the new unit is named "Camp 2"

### Requirement: [camp.add-place] Where a new camp goes
Except during deployment (`battle.place-camp`), a new camp SHALL face 0 with its centre on the camera's
focus rounded to whole mm. If it would be off the table or overlap a stand of the game, it moves as
`clip.place-units` says. If there is no room, no command is applied and the message "No free space on
the table for this unit." is shown.

#### Scenario: [camp.add-place#aside] The focus is taken
- **GIVEN** a Triumph! game with one 40 × 15 mm stand at (0, 0) facing 0, and the camera's focus
  at (0, 0)
- **WHEN** a "Camp" is added with Width 4.0 and Depth 2.0
- **THEN** it is at (0, -30)

#### Scenario: [camp.add-place#no-room] No room for the camp
- **GIVEN** a Triumph! game on a 960 × 640 mm table whose only stand has a rect base 960 mm wide
  and 640 mm deep at (0, 0)
- **WHEN** a "Camp" is added
- **THEN** no command is applied and the message "No free space on the table for this unit." is
  shown

### Requirement: [camp.preview] The dialog shows the camp's art
While a camp is chosen in Troop type, the "Add unit" dialog's preview (`troop.preview`) SHALL show
that kind's art (`camp.art-files`), on the chosen player's colour, with the kind's name as its
text alternative.

#### Scenario: [camp.preview#follows] From a troop to a camp and back
- **GIVEN** the "Add unit" dialog open on a new Triumph! game with "First stand is the general"
  checked
- **WHEN** Troop type is set to "Pack Trains (camels)", and then to "Knights"
- **THEN** the image's text alternative reads "Pack Trains (camels)", then "Knights, general", and
  the image is that art each time

### Requirement: [camp.art] Camps show their art
A stand with a `camp` SHALL be drawn with its kind's art, flat on top of its base, named
`stand-art:<stand ID>`. The art is the largest square that fits the base's width and depth,
centred on the base, its top edge towards the stand's front, and moves and turns with the stand,
previews included. The base's colour shows around it and where it is transparent. While the art is
loading, or if it fails to load, the camp is drawn as a stand without art, with no message.

#### Scenario: [camp.art#place] A turned camp's art
- **GIVEN** a Triumph! game with a stand of the camp `camp` and a 120 × 40 mm base at (100, 0)
  facing 900
- **WHEN** the art has loaded and the next frame is rendered
- **THEN** `stand-art:<the stand's ID>` shows the art of `camp`, and spans x 80 to 120 and y -20
  to 20, within 0.1 mm, on the base's top face
- **AND** the art's top edge is on the stand's east side, where its front marker is

#### Scenario: [camp.art#failed] Art that can't load
- **GIVEN** the request for the art of `camp` fails
- **WHEN** a "Camp" is added in a Triumph! game
- **THEN** the unit is added, its base and front marker are drawn, there is no
  `stand-art:<its stand's ID>`, and no message is shown

### Requirement: [camp.art-files] Every kind of camp has its art
The app SHALL serve one art image for each kind of camp at `triumph/camps/<kind ID>.webp`,
together at most 200 kB. `triumph/LICENSE.md` (`troop.art-files`) covers them and names their
folder.

#### Scenario: [camp.art-files#complete] Images and licence
- **WHEN** the app's public files are listed
- **THEN** `triumph/camps/` holds exactly the four images, each a WebP with transparency whose
  width and height in pixels are within 1 % of each other, and together they are at most 200,000
  bytes
- **AND** `triumph/LICENSE.md` contains `camps/`
