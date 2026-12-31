# scene-lighting Specification

## Purpose

How the 3D view is lit: one sun with shadows, a sky for each mat that is both the backdrop and the
soft light in the shade, light bounced off the ground and the terrain, and terrain models in natural
colours. It looks good by default and has no settings.

## Requirements

### Requirement: [light.sun] One sun lights the table
The 3D view SHALL be lit by one sun, fixed to the table: it stands 50° above the horizon in compass
direction 300° (west-north-west), within 1°, so shadows fall towards the south-east. Its direction is
the same on every mat and at every table size, and doesn't change as the camera moves.

#### Scenario: [light.sun#direction] Where the sun stands
- **GIVEN** a new game
- **THEN** there is one sun, 50° above the horizon in direction 300°, within 1°

#### Scenario: [light.sun#camera] The sun stays put
- **GIVEN** a new game
- **WHEN** the camera is panned, orbited to yaw 180° and zoomed
- **THEN** the sun's direction is unchanged

### Requirement: [light.casters] What casts and catches shadows
The table, hills, terrain models, scattered terrain items, stands, loose tokens, dice and the dice
tray SHALL cast shadows and catch them. Flat terrain, art and discs lying on other things only catch
them. Overlays do neither: outlines, ghosts, handles, rulers, rings, move and contact lines,
deployment zones, terrain cards and labels.

#### Scenario: [light.casters#pieces] Pieces cast shadows
- **GIVEN** a game with a stand, a `hill`, a `wood`, a loaded `barn` model, an objective loose token
  and one rolled D6
- **THEN** the table, the stand's base, the hill, the wood's trees, the barn, the token, the die and
  the dice tray each cast a shadow and catch shadows
- **AND** the wood's forest floor catches shadows and casts none

#### Scenario: [light.casters#placeholder] A model that hasn't loaded
- **GIVEN** the `barn` model's request fails
- **WHEN** a `barn` piece is drawn
- **THEN** the box standing in for it casts and catches shadows

#### Scenario: [light.casters#overlays] Overlays cast none
- **GIVEN** a game with a deployment shown and a selected stand
- **WHEN** the stand is being dragged, and later a ruler is shown
- **THEN** the stand's outline and ghost, the rotate handle, the move line, the deployment zones and
  the ruler neither cast nor catch shadows

### Requirement: [light.shadow-area] Shadows cover the whole table
Shadows SHALL be drawn everywhere on the table and the dice tray, for every table size, whatever the
camera shows.

#### Scenario: [light.shadow-area#largest] The largest table
- **GIVEN** a 3600 × 3600 mm table
- **THEN** the area in which shadows are drawn holds the table's four corners, the dice tray's four
  corners, and the points 300 mm above each of them

#### Scenario: [light.shadow-area#resize] Changing the table's size
- **GIVEN** a new game on the 1829 × 1219 mm table
- **WHEN** a `table.setup` makes the table 3600 mm wide and 1800 mm deep, and it is then undone
- **THEN** each time, by the next rendered frame, the shadow area holds the corners of the table and
  the tray

### Requirement: [light.shadow-follow] Shadows follow what casts them
A shadow SHALL be drawn in the same frame as the thing that casts it, also while the thing is dragged,
turned or tumbling. A frame in which only the camera moved doesn't work the shadows out again.

#### Scenario: [light.shadow-follow#drag] Dragging a stand
- **GIVEN** a new game
- **WHEN** the stand is dragged and drawn at (150, 50), with the button still held
- **THEN** the shadows were worked out again for that frame, with the stand at (150, 50)

#### Scenario: [light.shadow-follow#undo] Undoing a terrain move
- **GIVEN** a game in which a `barn` was moved from (0, 0) to (300, 0)
- **WHEN** undo is done
- **THEN** the shadows are worked out again for the next rendered frame, with the barn at (0, 0)

#### Scenario: [light.shadow-follow#model] A model that finishes loading
- **GIVEN** a `barn` piece drawn as a box while its model loads
- **WHEN** the model has loaded
- **THEN** the shadows are worked out again for the frame that first draws the model

#### Scenario: [light.shadow-follow#camera] Moving the camera
- **GIVEN** a game with a `barn`, drawn and at rest
- **WHEN** the camera is panned for 10 frames
- **THEN** the shadows aren't worked out again

### Requirement: [light.shadow-clip] Shadows end where the terrain is cut
The part of a terrain piece that is cut off at a table edge (`terrain.clip`) SHALL cast no shadow.

#### Scenario: [light.shadow-clip#edge] A barn over the edge
- **GIVEN** a 1829 × 1219 mm table with a loaded `barn` centred at (914, 0), so half of it is cut off
- **THEN** its shadow is cast only by the half that is drawn

### Requirement: [light.true-colours] Lighting keeps colours recognisable
On every mat the light SHALL be close to white, so player, token and terrain colours can be told
apart: in the sun's colour, and in the sky's light averaged over the upper half of the sky, no linear
red, green or blue component is more than 1.6 times another.

#### Scenario: [light.true-colours#mats] The light on every mat
- **WHEN** each of the seven mats' sun colour and average sky light are worked out
- **THEN** in each of the fourteen colours, the largest linear component is at most 1.6 times the
  smallest

### Requirement: [sky.mats] Each mat has its own sky
The 3D view's background SHALL be a drawn sky that suits the table's mat, with a sun colour and a soft
light of its own. It changes by the next rendered frame after the mat does. The sky doesn't move or
animate, and needs no download.

#### Scenario: [sky.mats#catalogue] Seven skies
- **WHEN** the mats' skies are listed
- **THEN** they are: `grass` clear blue with light clouds; `grass-dirt` pale blue and hazy;
  `forest-floor` overcast, grey-green; `wasteland` dusty, yellow-grey; `desert` deep blue over sandy
  haze, with few clouds; `snow` pale and overcast; `volcanic` dark smoke over a red horizon
- **AND** no two mats have the same sky colours

#### Scenario: [sky.mats#choose] Choosing Desert, and undoing it
- **GIVEN** a new game
- **WHEN** "Desert" is chosen in the "Table" menu, and then undo is done
- **THEN** the background, the sun's colour and the soft light are the `desert` ones after the choice
  and the `grass` ones after the undo, each by the next rendered frame

#### Scenario: [sky.mats#load] Loading a game
- **GIVEN** a game file whose table mat is `snow`
- **WHEN** it is loaded
- **THEN** the background is the `snow` sky

#### Scenario: [sky.mats#texture-failed] A mat texture that can't load
- **GIVEN** the Desert texture's request fails
- **WHEN** "Desert" is chosen in the "Table" menu
- **THEN** the background is the `desert` sky

### Requirement: [sky.ground] The sky meets a hazy ground
Below the horizon the background SHALL be the mat's base colour (`mat.catalog`) straight down, fading
through haze to the horizon, with no visible seam. The table and the dice tray cast a soft shadow on a
ground 70 mm below the table top. That ground can't be picked, and never hides anything.

#### Scenario: [sky.ground#down] Looking straight down
- **WHEN** the background colour straight down is worked out for each mat
- **THEN** it is that mat's base colour, such as `#c2a177` for `desert`

#### Scenario: [sky.ground#seam] No seam at the horizon
- **WHEN** each mat's background colour is worked out 0.1° above and 0.1° below the horizon
- **THEN** the two differ by at most 0.02 in each linear component

#### Scenario: [sky.ground#shadow] The table's shadow
- **GIVEN** a new game
- **THEN** a ground 70 mm below the table top catches shadows, casts none and reaches past the
  shadows of the table and the tray

#### Scenario: [sky.ground#pick] Clicking beside the table
- **GIVEN** a new game with its unit selected
- **WHEN** the player clicks the ground beside the table
- **THEN** nothing is selected and no command is applied

### Requirement: [light.sky] The sky lights the shade
Every surface SHALL be lit by the sky it faces, so sides turned from the sun are never black. The light
is the mat's own (`sky.mats`): its sky from above and its ground from below.

#### Scenario: [light.sky#shade] The shaded side of a barn
- **GIVEN** a game with a loaded `barn` on each mat in turn
- **THEN** the soft light on a vertical surface facing away from the sun is more than 0 in red, green
  and blue

### Requirement: [light.bounce] Ground and terrain bounce light
Sunlight and sky light reflected once by the table, the tray and the terrain SHALL light the surfaces
near them, in the reflecting surface's colour, and terrain SHALL block sky light from what is near it.
Stands, tokens and dice receive this light but don't change it. Until it is ready, `light.sky` stands
in for it.

#### Scenario: [light.bounce#colour] A red wall beside white ground
- **GIVEN** a test scene with a sunlit red wall standing on a white ground
- **WHEN** the bounced light has been worked out
- **THEN** the light arriving 20 mm in front of the wall's sunlit side is redder than the light
  arriving 1000 mm away from it

#### Scenario: [light.bounce#first] Before it is ready
- **GIVEN** a game with a `barn`
- **WHEN** the app draws its first frame
- **THEN** the table and the barn are lit by the sun and the sky, with no message

### Requirement: [light.bounce-update] Bounced light is worked out in the background
Bounced light SHALL be worked out again after the terrain, the mat or the table's size changes, or a
terrain model or mat texture loads. The work starts once nothing has changed for 300 ms, is spread over
frames, and pauses during a drag, turn, tumble or camera move. The last finished result stays in use
until the new one replaces it as a whole.

#### Scenario: [light.bounce-update#terrain] Moving a barn
- **GIVEN** a game with a `barn` whose bounced light is finished
- **WHEN** a `terrain.move` moving it is applied
- **THEN** no bounced light is worked out in the first 300 ms, the earlier result stays in use until
  the new one is finished, and the new one is worked out with the barn at its new place

#### Scenario: [light.bounce-update#restart] Changing again meanwhile
- **GIVEN** bounced light being worked out after a `terrain.move`
- **WHEN** a second `terrain.move` is applied before it is finished
- **THEN** the unfinished result is never shown, and the work starts again 300 ms later

#### Scenario: [light.bounce-update#pause] Moving the camera meanwhile
- **GIVEN** bounced light being worked out
- **WHEN** the camera is panned for 10 frames
- **THEN** none of it is worked out in those frames, and it goes on from where it was afterwards

#### Scenario: [light.bounce-update#stands] Moving a stand
- **GIVEN** a game with finished bounced light
- **WHEN** a `units.move` is applied and 1000 ms of frames pass
- **THEN** no bounced light is worked out

#### Scenario: [light.bounce-update#still] A finished scene draws nothing
- **GIVEN** a game whose bounced light is finished
- **WHEN** 1000 ms pass with no input
- **THEN** no frame is drawn

#### Scenario: [light.bounce-update#mat] Choosing another mat
- **GIVEN** a game on Grass whose bounced light is finished
- **WHEN** "Desert" is chosen in the "Table" menu
- **THEN** by the next rendered frame the scene is lit by the `desert` sky, without the bounced light
  worked out for `grass`, until the one for `desert` is finished

### Requirement: [light.natural-models] Terrain models have natural colours
No terrain model SHALL look like metal, whatever its file says. In the models of the nature kit, leaves
and grass are green, bark, wood and earth brown, and stone grey. The gallery's thumbnails show the same
colours and lighting.

#### Scenario: [light.natural-models#matte] No metal
- **WHEN** each of the 52 model files is loaded for drawing
- **THEN** every material in it has metalness 0

#### Scenario: [light.natural-models#palette] The nature kit's colours
- **WHEN** a tree, a pine and a large rock of the nature kit are loaded for drawing
- **THEN** in the leaves' and grass's colours green is the largest component, in the bark's and earth's
  colours red is the largest and blue the smallest, and in the stone's colour the largest component is
  at most 1.3 times the smallest

#### Scenario: [light.natural-models#thumbnails] The gallery matches
- **WHEN** the gallery's thumbnail of `wood` is drawn
- **THEN** it uses the same sun, sky light and model colours as a `wood` on the Grass mat
