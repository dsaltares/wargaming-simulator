## MODIFIED Requirements

### Requirement: [pack.data] A pack is data
A pack SHALL be plain data that a schema checks: its ID, name, units (chosen by the player, or
a fixed name and length in mm), table size presets, whether custom sizes are allowed, map
groups, dice kinds, terrain kinds, bases, troop types, camps, its fewest and
most players, and whether it has formations and factions. Unknown fields, and IDs that aren't in the app's catalogues, are refused with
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
"Rename…" and "General" (`troop.menu`). Hidden items are absent, not disabled.
Where another requirement shows or binds something this capability hides or changes, it
holds for Generic games only.

#### Scenario: [pack.hidden#game-menu] The Game menu
- **GIVEN** a new Triumph! game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load
  game…", "Players…", "Table" and "Theme"

#### Scenario: [pack.hidden#edit-menu] The Edit menu
- **GIVEN** a Triumph! game with one unit, selected
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Clipboard", "Cut", "Copy", "Paste", the
  heading "Select", "Select all", "Deselect all", the heading "Unit", "Edit unit", "Player",
  the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" is enabled and opens a submenu holding only "Rename…" and
  "General", in that order

#### Scenario: [pack.hidden#x-key] X removes nothing
- **GIVEN** a Triumph! game with one unit, selected, in the default view
- **WHEN** X is pressed, then Delete
- **THEN** no command is applied after X, and one `units.remove` after Delete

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
