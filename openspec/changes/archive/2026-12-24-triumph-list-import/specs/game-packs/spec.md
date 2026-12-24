## ADDED Requirements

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

## MODIFIED Requirements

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
  game…", "Players…", "Armies…", "Table" and "Theme"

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
