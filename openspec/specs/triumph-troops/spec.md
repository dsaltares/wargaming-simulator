# triumph-troops Specification

## Purpose

The troop types of Triumph!: what they are, how a stand is given one and made the general, how
the app adds them to the table, and the art that shows them.

## Requirements

### Requirement: [troop.types] The troop types
There SHALL be exactly 26 troop types, each with an ID, a name, a group and a base. Every base is
a rect 40 mm wide.

#### Scenario: [troop.types#list] The types in order
- **WHEN** the troop types are listed
- **THEN** they are these, in this order, given as `id` "Name" and base depth in mm:
  - "Open order foot": `archers` "Archers" 20, `bow-levy` "Bow Levy" 30, `light-foot` "Light
    Foot" 20, `light-spear` "Light Spear" 20, `rabble` "Rabble" 30, `raiders` "Raiders" 20,
    `skirmishers` "Skirmishers" 20, `warband` "Warband" 20
  - "Close order foot": `artillery` "Artillery" 40, `elite-foot` "Elite Foot" 15, `heavy-foot`
    "Heavy Foot" 15, `horde` "Horde" 40, `pavisiers` "Pavisiers" 40, `pike` "Pike" 15, `spear`
    "Spear" 15, `war-wagons` "War Wagons" 40, `warriors` "Warriors" 15
  - "Open order mounted": `bad-horse` "Bad Horse" 30, `battle-taxi` "Battle Taxi" 40, `chariots`
    "Chariots" 40, `elite-cavalry` "Elite Cavalry" 30, `horse-bow` "Horse Bow" 30,
    `javelin-cavalry` "Javelin Cavalry" 30, `knights` "Knights" 30
  - "Close order mounted": `cataphracts` "Cataphracts" 40, `elephants` "Elephants" 40

### Requirement: [troop.state] A stand's troop
A stand's optional `troop` field, its last, SHALL be exactly
`{ type, general?, halfPoints?, ally?, battleLine?, note? }`: `type` a troop type ID (`troop.types`),
`general` exactly `true` for a general and absent otherwise, and the rest as in `troop.listed`. A stand
without a troop type has no `troop` field. Decoding text that breaks this fails with
`invalid-shape` at the offending path. The stand's base isn't checked against its type, nor the
number of generals in a game.

#### Scenario: [troop.state#json] Stands with troops as JSON
- **WHEN** the default-game JSON of `state.model#example` with each of these added after the
  stand's `facing` is decoded as a game state and encoded again
  - `,"troop":{"type":"knights"}`
  - `,"wounds":2,"troop":{"type":"spear","general":true}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [troop.state#invalid] Invalid troops
- **WHEN** the stand's `troop` is, in turn, `{"type":"ninjas"}`, `{"type":"spear","general":false}`
  and `{"general":true}`, and the text is decoded as a game state
- **THEN** each fails with the error code `invalid-shape`, at the paths `stands.0.troop.type`,
  `stands.0.troop.general` and `stands.0.troop.type`

### Requirement: [troop.command] The general command
The troop command SHALL be exactly `stand.set-general` `{ standId, general }`, with `general`
`true` or `false`. Other args fail to decode with `invalid-shape` at the offending path.

#### Scenario: [troop.command#json] The command as JSON
- **WHEN** `{"type":"stand.set-general","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","general":false}}`
  is decoded as a command and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [troop.command#invalid] A general that isn't a boolean
- **WHEN** that text with `"general":1` is decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `args.general`

### Requirement: [troop.set-general] Making a stand the general
Applying `stand.set-general` SHALL set the stand's `troop.general` to `true`, or remove it when
`general` is `false`. Making a stand the general also changes the
player's other generals (`troop.one-general`). Nothing else changes. It fails, changing nothing, with `stand-not-found` for an unknown stand and
`no-troop` for a stand without a `troop` field.

#### Scenario: [troop.set-general#toggle] On and off
- **GIVEN** a game with two stands `A` and `B` of "Player 1", both with the troop
  `{ type: "knights" }`
- **WHEN** `stand.set-general` with `true` is applied to `A`, then to `B`, then with `false` to `B`
- **THEN** `A`'s troop is `{ type: "knights", general: true }` after the first, and
  `{ type: "knights" }`, with no `general` field, after the second and the third
- **AND** `B`'s troop is `{ type: "knights", general: true }` after the second only

#### Scenario: [troop.set-general#errors] Stands that can't be the general
- **GIVEN** a new game
- **WHEN** `stand.set-general` with `true` is applied to its stand, and, separately, to the stand
  `BBBBBBBBBBBBBBBBBBBBB`
- **THEN** they return the error codes `no-troop` and `stand-not-found`, and the game is unchanged

### Requirement: [troop.follow] A troop stays with its stand
Every other command SHALL keep a stand's troop on that stand, wherever it moves or turns. A copy of the
stand (`clip.copy`, `clip.paste`) has the same troop. Only being the general can change, as
`troop.one-general`, `troop.transfer-general` and `troop.paste-general` say.

#### Scenario: [troop.follow#paste] Moved, turned and pasted
- **GIVEN** a Triumph! game with one unit, "Knights", whose 40 × 30 mm stand at (0, 0) has the
  troop `{ type: "knights", general: true }`
- **WHEN** the unit is moved by (100, 0) and turned to facing 900, then copied and pasted
- **THEN** the first stand has the troop `{ type: "knights", general: true }`, and the pasted one
  `{ type: "knights" }`, in a unit named "Knights 2"

### Requirement: [troop.add] Adding troops
"Add" in a Triumph! game SHALL apply one `table.paste` adding, for each of the chosen number of
stands, one skirmish unit with `chain` 25 and `spread` 229 that holds one stand with the type's
base and `troop`. Each unit is named after the type, made free as `clip.names` says. If "First
stand is the general" is checked, the first stand alone is the general. The new units become the
only selection.

#### Scenario: [troop.add#row] Four Spear with the general
- **GIVEN** a new Triumph! game with the camera's focus at (0, -200)
- **WHEN** "Add unit" is chosen, Troop type is set to "Spear", Stands to 4, "First stand is the
  general" is checked and "Add" is clicked
- **THEN** exactly one `table.paste` is applied, adding the units "Spear", "Spear 2", "Spear 3"
  and "Spear 4", in that order, each with the formation
  `{ type: "skirmish", chain: 25, spread: 229 }` and one stand with the base
  `{ shape: "rect", width: 40, depth: 15 }`
- **AND** the first unit's stand has the troop `{ type: "spear", general: true }` and the others
  `{ type: "spear" }`, every ID is new, and the four units are the only selection
- **AND** one undo gives back the game without units

#### Scenario: [troop.add#names] The next free name
- **GIVEN** a Triumph! game whose only unit is named "Spear 2"
- **WHEN** 3 stands of "Spear" are added
- **THEN** the new units are named "Spear", "Spear 3" and "Spear 4", in that order

### Requirement: [troop.add-place] Where new troops go
Except during deployment (`battle.place-troops`), new troops SHALL stand in a row, facing 0, each
touching the next, the first one leftmost, with the row's centre on the camera's focus rounded to whole
mm. If a stand would be off the table or overlap a stand of the game, the row moves as
`clip.place-units` says. If there is no room, no command is applied and the message "No free space on
the table for this unit." is shown.

#### Scenario: [troop.add-place#row] A row about the focus
- **GIVEN** a new Triumph! game with the camera's focus at (0.4, -200)
- **WHEN** 4 stands of "Spear" are added
- **THEN** the stands are at (-60, -200), (-20, -200), (20, -200) and (60, -200), in that order,
  all facing 0

#### Scenario: [troop.add-place#aside] The focus is taken
- **GIVEN** a Triumph! game with one 40 × 15 mm stand at (0, 0) facing 0, and the camera's focus
  at (0, 0)
- **WHEN** 2 stands of "Knights" are added
- **THEN** they are at (-20, -25) and (20, -25)

#### Scenario: [troop.add-place#no-room] No room for the row
- **GIVEN** a Triumph! game on a 960 × 640 mm table whose only stand has a rect base 960 mm wide
  and 640 mm deep at (0, 0)
- **WHEN** 1 stand of "Archers" is added
- **THEN** no command is applied and the message "No free space on the table for this unit." is
  shown

### Requirement: [troop.preview] The dialog shows the type's art
The Triumph! "Add unit" dialog SHALL show the art (`troop.art`) of the chosen troop type, on the
chosen player's colour. It shows the general's art while "First stand is the general" is
checked. Its text alternative is the type's name, followed by ", general" for the general's art.

#### Scenario: [troop.preview#follows] The preview follows the fields
- **GIVEN** the "Add unit" dialog open on a new Triumph! game
- **WHEN** Troop type is set to "Knights", and then "First stand is the general" is checked
- **THEN** the image's text alternative reads "Archers" at first, then "Knights", then "Knights,
  general", and the image is that type's art each time

#### Scenario: [troop.preview#player] On the player's colour
- **GIVEN** the "Add unit" dialog open on a new Triumph! game
- **WHEN** Player is set to "Player 2"
- **THEN** the colour behind the art is `#d64545` at first, and then `#3d6fd6`

### Requirement: [troop.menu] "General" in the "Edit unit" menu
In a Triumph! game the "Edit unit" submenu SHALL hold, after "Rename…", a "General" item that is
checked when the unit's first stand is the general. Choosing it applies one `stand.set-general`
to that stand with the opposite value. It is disabled when the stand has no `troop` field.

#### Scenario: [troop.menu#toggle] Changing the general
- **GIVEN** a Triumph! game with one unit, selected, whose stand has the troop
  `{ type: "elephants" }`
- **WHEN** "General" is chosen in "Edit unit", and then chosen again
- **THEN** "General" is unchecked before the first and checked before the second
- **AND** two `stand.set-general` commands of the stand are applied, with `true` and then `false`

#### Scenario: [troop.menu#no-troop] A stand without a troop type
- **GIVEN** a Triumph! game with one unit, selected, whose stand has no `troop` field
- **WHEN** the "Edit unit" submenu is opened
- **THEN** "General" is unchecked and disabled

### Requirement: [troop.art] Stands show their type's art
A stand with a `troop` SHALL be drawn with its type's art, or its type's general's art for a
general, flat on top of its base, named `stand-art:<stand ID>`. The art spans the base's width
and depth with its top edge at the stand's front, and moves and turns with the stand, previews
included. The base's colour and front marker show through where the art is transparent. A stand
with neither a `troop` nor a `camp` (`camp.art`) has none.

#### Scenario: [troop.art#place] A turned stand's art
- **GIVEN** a Triumph! game with a stand of the troop `{ type: "knights" }` and a 40 × 30 mm base
  at (100, 0) facing 900
- **WHEN** the art has loaded and the next frame is rendered
- **THEN** `stand-art:<the stand's ID>` shows the art of `knights`, and spans x 85 to 115 and
  y -20 to 20, within 0.1 mm, on the base's top face
- **AND** the art's top edge is on the stand's east side, where its front marker is

#### Scenario: [troop.art#general] The general's art
- **GIVEN** that game, with the art loaded
- **WHEN** `stand.set-general` with `true` is applied to the stand and that art has loaded
- **THEN** `stand-art:<the stand's ID>` shows the general's art of `knights`

#### Scenario: [troop.art#none] A stand without a troop
- **GIVEN** a new Generic game
- **WHEN** the next frame is rendered
- **THEN** there is no object named `stand-art:<the stand's ID>`

### Requirement: [troop.art-files] Every type has its art and its licence
The app SHALL serve one art image for each troop type and one for its general, at
`triumph/<type ID>.webp` and `triumph/<type ID>-general.webp`, together at most 1.5 MB, and
`triumph/LICENSE.md` with the art's source, the authors' credits and the full text of its MIT
licence with the copyright line "Copyright (c) 2020 Leberecht Reinhold".

#### Scenario: [troop.art-files#complete] Images and licence
- **WHEN** the app's public files are listed
- **THEN** the 52 images are there, each a WebP whose width and depth in pixels match the
  proportions of the type's base within 3 %, and together they are at most 1,500,000 bytes
- **AND** `triumph/LICENSE.md` holds that copyright line, "Permission is hereby granted, free of
  charge", and `https://github.com/ArkeinGuardia/Triumph_TTS`

### Requirement: [troop.art-fallback] A stand without its art yet
While a stand's art is loading, or if it fails to load, the stand SHALL be drawn as one without a
`troop`, with no message. Art that fails to load is not retried until the page is reloaded.

#### Scenario: [troop.art-fallback#failed] Art that can't load
- **GIVEN** the request for the art of `spear` fails
- **WHEN** 1 stand of "Spear" is added in a Triumph! game
- **THEN** the unit is added, its base and front marker are drawn, there is no
  `stand-art:<its stand's ID>`, and no message is shown

### Requirement: [troop.one-general] A player has one general
When `stand.set-general` makes a stand the general, or `unit.add` or `table.paste` adds one that is,
every other general among the stands of that player's units SHALL become an ordinary stand, in the same
step of the history. Of several added together, the last stays the general. Other players' generals are
unchanged. A game that already has several generals of one player loads as it is.

#### Scenario: [troop.one-general#players] One each
- **GIVEN** a Triumph! game with the general `A` of "Player 1", the general `B` of "Player 2" and
  another stand `C` of "Player 1" with the troop `{ type: "spear" }`
- **WHEN** `stand.set-general` with `true` is applied to `C`
- **THEN** `C` and `B` are generals and `A` isn't, and one undo makes `A` the general again and not `C`

#### Scenario: [troop.one-general#add] A new general takes over
- **GIVEN** a Triumph! game whose "Player 1" has a general `A`
- **WHEN** 2 stands of "Knights" are added for "Player 1" with "First stand is the general" checked
- **THEN** exactly one command is applied, the first new stand is the only general, and one undo
  removes both stands and makes `A` the general again

#### Scenario: [troop.one-general#load] An earlier game with two
- **WHEN** a game state with two generals of "Player 1" is decoded as a game state
- **THEN** it decodes successfully, and both are still generals

### Requirement: [troop.transfer-general] A general given to another player
When `units.set-player` gives a player a general and they already have one, the arriving stand SHALL
become an ordinary stand. If they have none and several arrive, the first in the order of the game's
units and their stands stays the general, and the others become ordinary.

#### Scenario: [troop.transfer-general#taken] The player has a general
- **GIVEN** a Triumph! game with the general `A` of "Player 1" and the general `B` of "Player 2"
- **WHEN** `A`'s unit is given to seat 2
- **THEN** `B` is the only general, and `A` is an ordinary stand of "Player 2"

#### Scenario: [troop.transfer-general#free] The player has none
- **GIVEN** a Triumph! game with the general `A` of "Player 1" and no other general
- **WHEN** `A`'s unit is given to seat 2
- **THEN** `A` is still a general

### Requirement: [troop.paste-general] Pasting a general
A general pasted for a player (`player.paste`) who already has one, in the game or earlier in the same
paste, SHALL be pasted as an ordinary stand. The clipboard keeps it as a general.

#### Scenario: [troop.paste-general#cut] Cut and pasted twice
- **GIVEN** a Triumph! game whose only general is in the unit "Knights", selected
- **WHEN** it is cut, and then pasted twice
- **THEN** the first pasted stand is a general and the second has the troop `{ type: "knights" }`

### Requirement: [troop.listed] What a stand keeps of its list
A `troop`'s fields from an army list SHALL be `halfPoints`, a whole number from 1 to 20, what the stand is worth
in half points, absent when that is its type's cost (`army.points`); `ally`, exactly `true`, for a stand of an
allied contingent; `battleLine`, `all` or `half`, for one of an entry that is battle line wholly or by half; and
`note`, 1 to 120 characters without spaces at its ends. Like the rest of the troop, they stay with the stand.

#### Scenario: [troop.listed#json] A listed stand as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"troop":{"type":"knights","general":true,"halfPoints":7,"ally":true,"battleLine":"half","note":"Noble knights"}`
  added after the stand's `facing` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [troop.listed#invalid] Invalid fields
- **WHEN** that text is decoded with, in turn, `"halfPoints":8`, `"halfPoints":0`, `"ally":false`,
  `"battleLine":"none"` and `"note":""` instead
- **THEN** each fails with the error code `invalid-shape`, at the paths `stands.0.troop.halfPoints`,
  `stands.0.troop.halfPoints`, `stands.0.troop.ally`, `stands.0.troop.battleLine` and `stands.0.troop.note`
