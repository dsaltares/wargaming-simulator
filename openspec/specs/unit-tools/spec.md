# unit-tools Specification

## Purpose

The tools a player uses to make and manage units: adding a unit, grouping stands into one,
editing a unit's name and formation, ungrouping it, and seeing a unit's name and coherency on
the table.

## Requirements

### Requirement: [unit.default-name] New units get a free default name
A unit made in the app SHALL be offered the name "Unit N" by default, where N is the smallest
whole number from 1 up such that no unit in the game is named exactly "Unit N".

#### Scenario: [unit.default-name#gap] The first free number
- **GIVEN** a game whose units are named "Unit 1", "Unit 3" and "Skinks"
- **WHEN** the "Add unit" dialog is opened
- **THEN** its Name field reads "Unit 2"

### Requirement: [unit.add-dialog] The "Add unit" dialog
The "Add unit" toolbar button SHALL open an "Add unit" dialog with Name (default
`unit.default-name`), Player (`player.add-field`), Base (a preset of `unit.bases`, default "Square 25 mm", or "Custom" with
a choice of Rectangle (first), Round or Oval and sizes in whole mm: Width and
Depth, or Diameter), Stands (default 10) and Formation (`unit.formation-fields`). "Add" adds the
unit (`unit.add-place`); "Cancel" or Escape adds nothing. Invalid fields
(`unit.form-validation`) disable "Add".

#### Scenario: [unit.add-dialog#defaults] Default values
- **GIVEN** a new game
- **WHEN** "Add unit" is clicked
- **THEN** the dialog shows Name "Unit 2", Player "Player 1", Base "Square 25 mm", Stands 10, Formation "Close
  order" and Files 5, and "Add" is enabled

#### Scenario: [unit.add-dialog#cancel] Cancel adds nothing
- **GIVEN** the "Add unit" dialog with valid values
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied

### Requirement: [unit.formation-fields] Formation fields
The Formation field SHALL offer "Close order" (the default), which shows Files (default 5), and
"Skirmish", which shows Chain and Spread in the chosen measuring units (`measure.units`),
defaulting to 1 and 9 in, or 2.5 and 22.9 cm, plus Files (default 3) in "Add unit" and from
close order (`unit.formation-dialog`). Choosing a formation resets Files to its default. Chain and Spread are converted to whole mm with `Math.round`,
1 in being 25.4 mm.

#### Scenario: [unit.formation-fields#centimetres] Coherency in centimetres
- **GIVEN** the measuring units are centimetres
- **WHEN** "Add unit" is clicked and "Skirmish" is chosen
- **THEN** Chain reads 2.5 and Spread 22.9
- **AND** after Spread is set to 2, "Spread must be at least the chain distance." is shown and
  "Add" is disabled

#### Scenario: [unit.formation-fields#skirmish-files] Files in skirmish
- **GIVEN** the "Add unit" dialog with its default values
- **WHEN** "Skirmish" is chosen, then "Close order" again
- **THEN** Files reads 3 in skirmish and 5 back in close order

### Requirement: [unit.form-validation] Invalid unit fields
Names are trimmed before use. A unit form SHALL show a message, and disable its confirm
button, for: a name empty or over 40 characters, "Enter a name of 1 to 40 characters."; a size
not a whole number from 1 to 300, "Enter a whole number from 1 to 300."; Stands not a whole
number from 1 to 100, "Enter a whole number from 1 to 100."; Files, while Stands (S) is valid,
not a whole number from 1 to S, "Enter a whole number from 1 to S."; and the errors of
`unit.coherency-validation`.

#### Scenario: [unit.form-validation#invalid] Invalid values disable Add
- **GIVEN** the "Add unit" dialog with its default values
- **WHEN** Name is set to "   ", then restored, and Stands is set to 0, then 101, then 12.5,
  then 3
- **THEN** "Enter a name of 1 to 40 characters." shows for the blank name, "Enter a whole number
  from 1 to 100." for each bad Stands value, and "Enter a whole number from 1 to 3." for Files
  5 with 3 stands, and "Add" is disabled each time

### Requirement: [unit.coherency-validation] Invalid coherency distances
Chain or Spread that is not a number with at most one decimal from 0.1 to 120 in (or 300 cm)
SHALL show "Enter a distance from 0.1 to 120 in." (or "… to 300 cm."), and Spread less than
Chain SHALL show "Spread must be at least the chain distance.", each disabling the confirm
button.

#### Scenario: [unit.coherency-validation#range] Out-of-range chain
- **GIVEN** the "Add unit" dialog with "Skirmish" chosen and the units in inches
- **WHEN** Chain is set to 0, then 0.05, then 121
- **THEN** each time "Enter a distance from 0.1 to 120 in." is shown and "Add" is disabled

### Requirement: [unit.bases] The preset bases
The Base field SHALL list preset bases grouped by shape, then "Custom". A rect label reads
frontage × depth. An oval label reads long × short, and its long side runs from front to
back.

#### Scenario: [unit.bases#presets] Presets and their bases
- **WHEN** the Base field of the "Add unit" dialog is opened
- **THEN** it lists, in this order, these items, each giving the base shown (`w` width, `d`
  depth, `⌀` diameter, all mm), then "Custom":
  - "Square 20 mm" rect w 20 d 20; "Square 25 mm" rect w 25 d 25; "Square 40 mm" rect w 40
    d 40; "Square 50 mm" rect w 50 d 50
  - "Rect 25 × 50 mm" rect w 25 d 50; "Rect 40 × 15 mm" rect w 40 d 15; "Rect 40 × 20 mm"
    rect w 40 d 20; "Rect 40 × 30 mm" rect w 40 d 30
  - "Round 25 mm" ⌀ 25; "Round 32 mm" ⌀ 32; "Round 40 mm" ⌀ 40; "Round 50 mm" ⌀ 50;
    "Round 60 mm" ⌀ 60
  - "Oval 60 × 35 mm" oval w 35 d 60; "Oval 75 × 42 mm" oval w 42 d 75; "Oval 90 × 52 mm" oval
    w 52 d 90; "Oval 105 × 70 mm" oval w 70 d 105

### Requirement: [unit.add-place] A new unit goes at the centre of the view
Adding a unit SHALL apply one `unit.add` with new IDs for the unit and each stand, all
facing 0, laid out in close order with the chosen files, or as `unit.skirmish-layout` says. The
layout's centre (`state.unit-centre`) goes on the camera's focus rounded to whole mm, and each
stand's centre is rounded to 0.1 mm (`state.integers`). A layout that would be off the table or
on a stand moves as `state.placement` says. The new unit becomes the only selected unit.

#### Scenario: [unit.add-place#focus] A regiment at the focus
- **GIVEN** a game with no stands and the camera's focus at (300, 200)
- **WHEN** a unit of 6 "Square 25 mm" stands in close order with 3 files is added
- **THEN** exactly one `unit.add` command is applied, adding a close-order unit with 3 files
  whose stands are at (275, 212.5), (300, 212.5), (325, 212.5), (275, 187.5), (300, 187.5) and
  (325, 187.5), all facing 0, each with a new 21-character ID
- **AND** the new unit is the only selected unit

#### Scenario: [unit.add-place#single] A single stand at a rounded focus
- **GIVEN** a game with no stands and the camera's focus at (300.4, 199.6)
- **WHEN** a unit of 1 "Round 32 mm" stand in skirmish is added
- **THEN** its stand is at (300, 200) with base `{ shape: "round", diameter: 32 }`

#### Scenario: [unit.add-place#nearest] Moved aside when the focus is taken
- **GIVEN** a new game with the camera's focus at (0, 0)
- **WHEN** a unit of 1 "Square 25 mm" stand is added
- **THEN** its stand is centred at (0, -25), touching the first stand

### Requirement: [unit.skirmish-layout] A new skirmish unit is staggered
A new skirmish unit's stands SHALL be laid out staggered (`state.stagger`) with the chosen
Files and chain, facing 0, with the layout's centre (the mean of its centres) on the camera's
focus as `state.stagger-place` says, then placed as `unit.add-place` says.

#### Scenario: [unit.skirmish-layout#gaps] Skirmish stands with gaps
- **GIVEN** a game with no stands and the camera's focus at (0, 0)
- **WHEN** a unit of 10 "Round 25 mm" stands in skirmish with Chain 1 in, Spread 9 in and
  Files 3 is added
- **THEN** the unit's formation is `{ type: "skirmish", chain: 25, spread: 229 }`
- **AND** its stands are in rows 32 mm apart, 37 mm apart in a row (25 mm plus a 12 mm gap):
  three at y = 32, at x = -37, 0 and 37; four at y = 0, at x = -55.5, -18.5, 18.5 and 55.5;
  and three at y = -32, at x = -37, 0 and 37

#### Scenario: [unit.skirmish-layout#files] Two files
- **GIVEN** a game with no stands and the camera's focus at (0, 0)
- **WHEN** a unit of 5 "Round 25 mm" stands in skirmish with Chain 1 in and Files 2 is added
- **THEN** its stands are at (-18.5, 19.2), (18.5, 19.2), (-37, -12.8), (0, -12.8) and
  (37, -12.8)

### Requirement: [unit.no-room] No room for a unit
When a unit cannot be placed (`state.placement` finds no free offset), adding, grouping or
re-forming it SHALL apply no command and show the message "No free space on the table for this
unit."

#### Scenario: [unit.no-room#add] No room on the table
- **GIVEN** a game whose only stand has a rect base 1829 mm wide and 1219 mm deep at (0, 0)
- **WHEN** a unit of 1 "Round 25 mm" stand is added
- **THEN** no command is applied
- **AND** the message "No free space on the table for this unit." is shown

### Requirement: [unit.group-dialog] Grouping the selected stands
The "Group" toolbar button SHALL be enabled when the selection covers at least two stands
(every stand of each selected unit, or the selected stands), all of one player, and measure mode is
off. Its "Group"
dialog has the Name and Formation fields of `unit.add-dialog`, Files defaulting to min(5, stands). "Group" applies one `unit.group` with a new unit ID and the stands in
selection order (`unit.group-order`), and the new unit becomes the only selected unit. "Cancel"
or Escape groups nothing.

#### Scenario: [unit.group-dialog#regiment] Two units become a regiment
- **GIVEN** a game with one-stand units "Unit 1" (25 × 25 mm rect stand `A` at (0, 0)) and
  "Unit 2" (25 × 25 mm rect stand `B` at (-200, 0)), with "Unit 1" selected and then "Unit 2"
  Shift+clicked
- **WHEN** "Group" is clicked, Close order with 2 files is chosen, and "Group" is clicked in the
  dialog
- **THEN** one `unit.group` is applied whose `standIds` are [`A`, `B`]; `B` is at (25, 0)
- **AND** the game has one unit, named "Unit 3", and it is the only selected unit

#### Scenario: [unit.group-dialog#disabled] Fewer than two stands
- **GIVEN** a new game with its unit selected
- **WHEN** the toolbar is shown
- **THEN** "Group" is disabled

#### Scenario: [unit.group-dialog#players] Units of two players
- **GIVEN** a game with a one-stand unit of "Player 1" and one of "Player 2", both selected
- **WHEN** the "Edit" menu is opened, and again after both units were given to "Player 2"
- **THEN** "Group" is disabled, and then enabled

### Requirement: [unit.group-order] Grouped stands keep the order they were selected in
The stands of a new group SHALL be in selection order: the selected units in the order they
were selected, each with its stands in its own order, or the selected stands in the order they
were selected.

#### Scenario: [unit.group-order#stands] Stands in the order clicked
- **GIVEN** a game with one-stand units holding `A`, `B` and `C`, and the stands `C`, then `A`,
  then `B` selected with Alt and Shift held
- **WHEN** they are grouped in skirmish
- **THEN** the `unit.group` command's `standIds` are [`C`, `A`, `B`]

### Requirement: [unit.mixed-bases] Close order needs one base
When a form's stands include a base that can't fit close order whatever the files
(`state.slot-span`), "Close order" SHALL be disabled and "Skirmish" chosen, and the form reads
"Close order needs bases that fill one slot or a whole block of slots." Bases that fit leave
"Close order" enabled.

#### Scenario: [unit.mixed-bases#group] Mixed bases can only skirmish
- **GIVEN** a game with one-stand units holding a 25 × 25 mm rect stand and a round 32 mm
  stand, both selected
- **WHEN** "Group" is clicked
- **THEN** "Close order" is disabled, "Skirmish" is chosen, and "Close order needs bases that
  fill one slot or a whole block of slots." is shown

#### Scenario: [unit.mixed-bases#fits] Bases that fit can form up
- **GIVEN** the selection of `unit.files-range#monster`
- **WHEN** "Group" is clicked
- **THEN** "Close order" is enabled and chosen, Files reads 3, and no message is shown

### Requirement: [unit.edit-menu] The "Edit unit" menu
The "Edit unit" toolbar menu SHALL be enabled when exactly one unit is selected and measure mode
is off. It holds "Rename…" (`unit.rename-dialog`), "Reform…" (`unit.formation-dialog`),
"Remove a casualty" (`unit.casualty`), "Remove casualties…" (`unit.casualties-dialog`) and
"Ungroup" (`unit.ungroup-action`), which is disabled for a one-stand unit.

#### Scenario: [unit.edit-menu#disabled] Menu and item states
- **GIVEN** a game with two one-stand units
- **WHEN** nothing is selected, then one unit is selected, then both are
- **THEN** "Edit unit" is disabled, then enabled with "Ungroup" disabled, then disabled

### Requirement: [unit.rename-dialog] Renaming a unit
"Rename…" SHALL open a "Rename unit" dialog whose Name field starts with the unit's name and is
validated as in `unit.form-validation`. "Rename" applies one `unit.rename` with the trimmed
name; "Cancel" or Escape applies none.

#### Scenario: [unit.rename-dialog#rename] Rename a unit
- **GIVEN** a new game with its unit selected
- **WHEN** "Rename…" is chosen in "Edit unit", the name is set to "  Skinks " and "Rename" is
  clicked
- **THEN** one `unit.rename` is applied and the unit is named "Skinks"

### Requirement: [unit.formation-dialog] Changing a unit's formation
"Reform…" SHALL open a "Reform" dialog with the fields of `unit.formation-fields`, starting
from the unit's formation, with Files limited as `unit.files-range` says and close order as
`unit.mixed-bases` says, then Face (`unit.reform-face`). For a close-order unit, Skirmish's
Files defaults to the unit's files and is sent as `stagger`; a skirmish unit sends `stagger`
as `unit.redress` says. "Reform" applies one `unit.reform`; "Cancel" or Escape applies none.

#### Scenario: [unit.formation-dialog#skirmish] Switch to skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen, "Skirmish" is picked and "Reform" is clicked
- **THEN** Files reads 3 before "Reform", and one `unit.reform` is applied with `stagger` 3
  and `face` `front`
- **AND** the unit is skirmish with `chain` 25 and `spread` 229, its stands where
  `state.reform-skirmish#to-skirmish` puts them

#### Scenario: [unit.formation-dialog#skirmish-stays] Changing coherency moves nothing
- **GIVEN** the skirmish unit of `state.coherency#in`, selected
- **WHEN** "Reform…" is chosen, "Redress the stands" is unticked, Spread is set to 10 and
  "Reform" is clicked
- **THEN** one `unit.reform` without `stagger` and with `face` `front` is applied, `spread`
  is 254 and no stand has moved

#### Scenario: [unit.formation-dialog#centre] Forming up keeps the centre
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen, Files is set to 4 and "Reform" is clicked
- **THEN** one `unit.reform` with close order, 4 files and `face` `front` is applied, and the
  stands are where `state.reform#files` puts them

### Requirement: [unit.ungroup-action] Ungrouping a unit
"Ungroup" SHALL apply one `unit.ungroup` with a new ID per stand and the names "<name> 1",
"<name> 2", … in stand order, where `<name>` is the unit's name cut to its first 40 − L
characters (L the length of " k") and trimmed. The new units are all selected.

#### Scenario: [unit.ungroup-action#names] Ungroup
- **GIVEN** the unit "Spearmen" of `state.ungroup#regiment`, selected
- **WHEN** "Ungroup" is chosen in "Edit unit"
- **THEN** one `unit.ungroup` is applied, the game has units "Spearmen 1" (holding `A`) and
  "Spearmen 2" (holding `B`), and both are selected

### Requirement: [unit.label] Hovering a stand shows its unit's name
While the pointer is over a stand and no drag or turn is in progress, a label SHALL show the
name of the stand's unit and of its player, as "<name> — <player>", with its tokens and wounds (`token.label`), centred over the unit's centre (`state.unit-centre`) on screen. A
skirmish unit out of coherency (`state.coherency`) reads "<name> — <player> — out of coherency". The label
is hidden otherwise.

#### Scenario: [unit.label#hover] Name on hover
- **GIVEN** the default view of a new game whose unit is named "Unit 1"
- **WHEN** the pointer moves over the stand, then over empty table
- **THEN** the label reads "Unit 1 — Player 1" while over the stand, and is hidden after

#### Scenario: [unit.label#incoherent] Out of coherency
- **GIVEN** the default view of a game with the out-of-coherency unit of
  `state.coherency#chain`, named "Skinks"
- **WHEN** the pointer moves over its first stand
- **THEN** the label reads "Skinks — Player 1 — out of coherency"

#### Scenario: [unit.label#drag] Hidden while dragging
- **GIVEN** the default view of a new game with the pointer over the stand
- **WHEN** the stand is left-dragged and the button is still held
- **THEN** no label is shown

#### Scenario: [unit.label#player] The other player's unit
- **GIVEN** the default view of a new game whose unit was given to seat 2, whose player is named "Ann"
- **WHEN** the pointer moves over the stand
- **THEN** the label reads "Unit 1 — Ann"

### Requirement: [unit.coherency-warning] Out-of-coherency units are outlined
Every stand of a skirmish unit that is out of coherency in the game state SHALL be drawn with a
warning outline around its base, in the same red in every theme. No other stand has one. The
outline follows the game state, not a drag in progress.

#### Scenario: [unit.coherency-warning#outline] Outlines follow coherency
- **GIVEN** the default view of a game with the unit of `state.coherency#in`
- **WHEN** a `stand.move` moving its third stand to (300, 0) is applied, and then one moving it
  back to (80, 0)
- **THEN** no stand has a warning outline at first, all three do after the first move, and none
  does after the second

### Requirement: [unit.files-range] Files for close order over mixed bases
For close order in the "Group" and "Formation" dialogs, Files SHALL be a whole number from W to
M, where W is the most files any one stand spans and M the sum of the stands' spans in files
(`state.slot-span`); otherwise "Enter a whole number from W to M." is shown and the confirm
button is disabled, in place of the 1 to S of `unit.form-validation`. A default Files below W
is raised to W. With one base, W is 1 and M is the number of stands.

#### Scenario: [unit.files-range#monster] Files around a monster
- **GIVEN** a game with one-stand units holding 20 × 20 mm rect stands `A` and `B` and a
  40 × 40 mm rect stand `M`, all three selected
- **WHEN** "Group" is clicked, "Close order" is chosen, and Files is set to 1, then 5, then 4
- **THEN** "Enter a whole number from 2 to 4." is shown and "Group" is disabled for 1 and 5,
  and for 4 no message is shown and "Group" is enabled

### Requirement: [unit.reform-face] The Face field
The "Reform" dialog (`unit.formation-dialog`) SHALL have a Face field after the formation
fields, with the choices "Front" (the default), "Left", "Right" and "Back", sent as `face`
`front`, `left`, `right` or `back`.

#### Scenario: [unit.reform-face#right] Reform facing right
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", Face is set to "Right" and "Reform" is clicked
- **THEN** Face read "Front" and Files 3 when the dialog opened
- **AND** one `unit.reform` is applied with close order, 3 files and `face` `right`, and the
  stands are where `state.reform#right` puts them

### Requirement: [unit.redress] Redressing a skirmish unit
For a skirmish unit with "Skirmish" chosen, the "Reform" dialog SHALL show a "Redress the
stands" checkbox, ticked when the dialog opens. Ticked, it shows Files (default 3) and
"Reform" sends Files as `stagger`. Unticked, Files is hidden, Face reads "Front" and is
disabled, and no `stagger` is sent. The checkbox is shown in no other case.

#### Scenario: [unit.redress#redress] Redress facing right
- **GIVEN** the skirmish unit of `state.coherency#in`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", Files is set to 1, Face to "Right", and
  "Reform" is clicked
- **THEN** "Redress the stands" was ticked and Files read 3 when the dialog opened
- **AND** one `unit.reform` is applied with `stagger` 1 and `face` `right`, and the stands are
  where `state.reform-skirmish#redress` puts them

#### Scenario: [unit.redress#untick] Unticking keeps the stands
- **GIVEN** the skirmish unit of `state.coherency#in`, selected, with Face set to "Back" in its
  "Reform" dialog
- **WHEN** "Redress the stands" is unticked
- **THEN** Files is hidden, and Face reads "Front" and is disabled

#### Scenario: [unit.redress#close-order] No checkbox for a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Reform…" is chosen in "Edit unit", then "Skirmish" is picked
- **THEN** no "Redress the stands" checkbox is shown, before or after picking "Skirmish"

### Requirement: [unit.casualty] Removing a casualty
"Remove a casualty" in "Edit unit", and the key in the physical X position, SHALL apply one
`stands.remove` naming the last stand in the selected unit's `standIds`. The unit stays
selected while it has stands. The menu item shows the hint "X". The key does nothing unless
exactly one unit is selected, nor while a menu or dialog is open, a drag, turn or box is in
progress, measure or terrain mode is on, or Ctrl or Cmd is held (`clip.keys`).

#### Scenario: [unit.casualty#menu] The rear stand goes
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove a casualty" is chosen in "Edit unit"
- **THEN** exactly one `stands.remove` naming `S7` is applied, `S1` to `S6` have not moved,
  and the regiment is still the only selected unit

#### Scenario: [unit.casualty#key] X removes the next one
- **GIVEN** the regiment of `unit.casualty#menu` after its casualty, still selected, in the
  default view
- **WHEN** X is pressed
- **THEN** exactly one `stands.remove` naming `S6` is applied

#### Scenario: [unit.casualty#last] The last stand takes the unit
- **GIVEN** a new game with its unit selected, in the default view
- **WHEN** X is pressed
- **THEN** one `stands.remove` naming its stand is applied, the game has no units, and nothing
  is selected

#### Scenario: [unit.casualty#ignored] X with no single unit, or measuring
- **GIVEN** the default view of a game with two one-stand units, both selected
- **WHEN** X is pressed; then one unit is selected, measure mode is turned on and X is pressed;
  then measure mode is turned off and X is pressed with Cmd held, on Windows
- **THEN** no command is applied

### Requirement: [unit.casualties-dialog] Removing several casualties
"Remove casualties…" in "Edit unit" SHALL open a "Remove casualties" dialog with a Casualties
field, default 1. It must be a whole number from 1 to S, the unit's stand count; otherwise
"Enter a whole number from 1 to S." is shown and "Remove" is disabled. "Remove" applies one
`stands.remove` naming the unit's last N stands in `standIds` order. The unit stays selected
while it has stands. "Cancel" or Escape applies none.

#### Scenario: [unit.casualties-dialog#two] Two casualties from the rear
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove casualties…" is chosen in "Edit unit", Casualties is set to 2 and "Remove"
  is clicked
- **THEN** exactly one `stands.remove` naming `S6` and `S7` is applied, `S1` to `S5` have not
  moved, and the regiment is still the only selected unit

#### Scenario: [unit.casualties-dialog#range] Out of range
- **GIVEN** the "Remove casualties" dialog of the 7-stand regiment of `state.close-order#layout`
- **WHEN** Casualties is set to 0, then 8, then 1.5
- **THEN** each time "Enter a whole number from 1 to 7." is shown and "Remove" is disabled

#### Scenario: [unit.casualties-dialog#all] Removing every stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Remove casualties…" is chosen, Casualties is set to 7 and "Remove" is clicked
- **THEN** one `stands.remove` naming `S1` to `S7` is applied, the game has no units, and
  nothing is selected

#### Scenario: [unit.casualties-dialog#cancel] Cancel removes nothing
- **GIVEN** the "Remove casualties" dialog of the 7-stand regiment of `state.close-order#layout`
- **WHEN** "Cancel" is clicked, and, after reopening it, Escape is pressed
- **THEN** the dialog closes each time and no command is applied
