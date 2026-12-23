# triumph-factions Specification

## Purpose

The factions of Triumph!: its army lists, with what setting up a game needs of each, and choosing one
for a player.

## Requirements

### Requirement: [faction.lists] The army lists
There SHALL be exactly 656 army lists, in the order of the published Triumph! lists, each with an ID, a name, its first and last year (negative for BC), one or more invasion ratings, one or more
maneuver ratings, and one or more homes. A rating is 0 to 4. A home is one or more of the topographies
`arable`, `forest`, `hilly`, `steppe`, `dry`, `marsh` and `delta`. Each rating and home may have a note
saying when it applies.

#### Scenario: [faction.lists#all] The whole catalogue
- **WHEN** the army lists are read
- **THEN** there are 656, the first `1a` "Early Sumerian" and the last `359f` "California Coastal First
  Nations", with 656 different IDs and 656 different names
- **AND** in each, the first year isn't after the last, every rating is a whole number from 0 to 4, every
  topography is one of the seven, and no name or note is empty or starts or ends with a space

#### Scenario: [faction.lists#notes] A list with two ratings
- **WHEN** the list `73c` is read
- **THEN** it is "Alexandrian Macedonian", from -335 to -319, with the invasion ratings 4, "Under
  Alexander 335-328 BC", and 2, "In Macedonia under Antipater 334-319 BC", the maneuver rating 2 and the
  home `arable`

#### Scenario: [faction.lists#homes] A list with two homes
- **WHEN** the list `44b` is read
- **THEN** it is "Kushite Egyptian", with the homes `dry` and `delta`, "728-662 BC", and `dry`, "745-729
  and 661-593 BC"

### Requirement: [faction.state] A player's faction
A player's optional `faction` field, its last, SHALL be the ID of an army list (`faction.lists`). A
player without a faction has no such field. Any other value fails to decode with `invalid-shape` at the
player's `faction`. Two players may have the same faction.

#### Scenario: [faction.state#json] Two factions as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"players":[{"seat":1,"name":"Player 1","colour":"red","faction":"73c"},{"seat":2,"name":"Player 2","colour":"blue","faction":"73c"}],"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [faction.state#invalid] No such list
- **WHEN** the second player's faction there is `"999z"` instead, and the text is decoded
- **THEN** it fails with the error code `invalid-shape` and the path `players.1.faction`

### Requirement: [faction.label] How a list is named
Wherever a list is offered or chosen it SHALL read "<name> (<dates>)". The dates are both years joined by
an en dash with "BC" or "AD" after the last; or each year with its own, "664 BC – 70 AD", when the first
is BC and the last AD; or one year when they are the same.

#### Scenario: [faction.label#dates] Every form of dates
- **WHEN** the lists `1a`, `64a`, `157d` and `359f` are shown
- **THEN** they read "Early Sumerian (3000–2800 BC)", "Later Libyan (664 BC – 70 AD)", "Norman Conquest
  (1066 AD)" and "California Coastal First Nations (1100–1770 AD)"

### Requirement: [faction.field] Choosing a faction
In a Triumph! game each row of the "Players" dialog SHALL have a Faction button reading the player's list,
or "No faction". It opens a list with a search box, focused, offering "No faction" and then every army
list in order, the current choice marked. Choosing one, by click or with the arrow keys and Enter, closes
the list and sets the row. Escape closes the list alone. "Save" saves it with the rest
(`player.dialog-save`).

#### Scenario: [faction.field#choose] Choosing and saving
- **GIVEN** the "Players" dialog open on a new Triumph! game
- **WHEN** the first row's Faction is opened, "alexandrian" is typed, "Alexandrian Macedonian (335–319 BC)"
  is chosen and "Save" is clicked
- **THEN** Faction read "No faction" at first and the list's name after the choice
- **AND** exactly one `players.set` is applied, "Player 1" has the faction `73c` and "Player 2" has none

#### Scenario: [faction.field#none] Back to no faction
- **GIVEN** a Triumph! game whose first player has the faction `73c`, with the "Players" dialog open
- **WHEN** "No faction" is chosen in the first row's Faction and "Save" is clicked
- **THEN** the state has no `players` field, both players being the default ones

#### Scenario: [faction.field#keys] With the keyboard
- **GIVEN** the "Players" dialog open on a new Triumph! game, with the first row's Faction open
- **WHEN** Escape is pressed; and then Faction is opened again, "norman conquest" is typed and Enter is
  pressed
- **THEN** Escape closes only the list, leaving the dialog open with "No faction", and after Enter the
  row reads "Norman Conquest (1066 AD)"

### Requirement: [faction.search] Searching the lists
The search box SHALL leave the lists whose name contains every word typed, in catalogue order, ignoring
case and accents. "No faction" shows only while nothing is typed,
and the first match is then highlighted for Enter. When no list matches, "No army list
matches." shows.

#### Scenario: [faction.search#words] Words in any order
- **GIVEN** the Faction list open in the "Players" dialog
- **WHEN** "SUMERIAN" is typed, then "lombard alfold", then "sumerian norman"
- **THEN** the lists offered are named "Early Sumerian", "Gilgamesh Era Sumerian", "Great Revolt Sumerian"
  and "Sumerian Successor States", in that order; then only "Alföld Early Lombard"; then none, with "No
  army list matches."

### Requirement: [faction.summary] What the chosen list says
Under a row whose player has a faction, the "Players" dialog SHALL show three lines: "Invasion " and the
invasion ratings, "Maneuver " and the maneuver ratings, and "Home " and the homes. The entries of a line
are joined by "; ", each followed by its note in brackets if it has one. A home reads the names of its
topographies, "Arable", "Forest", "Hilly", "Steppe", "Dry", "Marsh" and "Delta", joined by " or ".

#### Scenario: [faction.summary#notes] Ratings with notes
- **GIVEN** the "Players" dialog open on a new Triumph! game
- **WHEN** the first player's Faction is set to "Alexandrian Macedonian (335–319 BC)"
- **THEN** the row shows "Invasion 4 (Under Alexander 335-328 BC); 2 (In Macedonia under Antipater 334-319
  BC)", "Maneuver 2" and "Home Arable", and the second row shows no such lines

#### Scenario: [faction.summary#homes] Homes with notes
- **GIVEN** the "Players" dialog open on a new Triumph! game
- **WHEN** the first player's Faction is set to "Kushite Egyptian (745–593 BC)"
- **THEN** its third line reads "Home Dry or Delta (728-662 BC); Dry (745-729 and 661-593 BC)"
