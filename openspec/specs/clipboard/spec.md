# clipboard Specification

## Purpose

The clipboard copies, cuts and pastes what is selected (units, stands, loose tokens or terrain
pieces), from the "Edit" menu or the keyboard, and keeps it in this browser so it can be pasted
into any game with the same pack.

## Requirements

### Requirement: [clip.command] The paste command
The `table.paste` command SHALL have the `args` `{ units, terrain, looseTokens }`: `units` a
list of `{ unit, stands }`, each shaped as `unit.add`'s args (`state.unit-commands`), `terrain`
a list of terrain pieces (`terrain.piece`) and `looseTokens` a list of loose tokens
(`loose.token`). The three lists together hold at least one entry. Other args fail to decode
with `invalid-shape` at the offending path.

#### Scenario: [clip.command#json] A paste as JSON
- **WHEN** the text
  `{"type":"table.paste","args":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 2","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":300,"y":200},"facing":0}]}],"terrain":[],"looseTokens":[{"id":"B1astXq8_Pw3rTz-k7Ld5","kind":"blast","position":{"x":100,"y":0}}]}}`
  is decoded as a command and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [clip.command#empty] Nothing to paste
- **WHEN** `{"type":"table.paste","args":{"units":[],"terrain":[],"looseTokens":[]}}` is
  decoded as a command
- **THEN** it fails with the error code `invalid-shape` and the path `args`

### Requirement: [clip.apply] Applying a paste
`table.paste` SHALL add each entry of `units` in order as `unit.add` does, then each piece of
`terrain` as `terrain.add` does, then each token of `looseTokens` as `loose.add` does, each
checked against the game as the earlier entries left it. If any of them fails, the command
fails with that error code and changes nothing. It is one step of the history.

#### Scenario: [clip.apply#append] A unit, a hill and a blast
- **GIVEN** a new game
- **WHEN** a `table.paste` is applied holding a one-stand unit with a 25 × 25 mm rect stand at
  (300, 0), the hill of `terrain.piece#json` and a `blast` at (100, 0), all with new IDs
- **THEN** the game has two units, the new one second, `terrain` holds the hill and
  `looseTokens` the blast
- **AND** the history has one more step, and one undo gives back the new game

#### Scenario: [clip.apply#errors] A failing entry adds nothing
- **GIVEN** a new game
- **WHEN** `table.paste` is applied with two one-stand units whose 25 × 25 mm rect stands are at
  (300, 0) and (310, 0); separately with a `blast` whose ID is the new game's stand ID; and
  separately with a `house` at (915, 0)
- **THEN** they fail with `stand-overlap`, `duplicate-id` and `off-table` in turn, and the game
  still equals the new game

### Requirement: [clip.copy] Copying the selection
"Copy" SHALL replace the clipboard with copies of what is selected: outside terrain mode the
selected units, each with all its stands, in game order, the selected stands (`clip.stands`), or
the selected loose tokens in list order; in terrain mode the selected pieces in `terrain` order.
Each copy is as the game holds it. Copying applies no command and leaves the selection as it
was.

#### Scenario: [clip.copy#units] Copy two units
- **GIVEN** a game whose one-stand units hold, in this order, the 25 × 25 mm rect stands `A` at
  (0, 0), `B` at (-200, 0) and `C` at (200, 0), with `C`'s unit and then `A`'s unit selected
- **WHEN** "Copy" is chosen in the "Edit" menu
- **THEN** no command is applied and the units of `C` and `A` are still selected
- **AND** the clipboard holds the units of `A` and `C`, in that order, each with its stand

#### Scenario: [clip.copy#replace] A copy replaces the last one
- **GIVEN** the game of `clip.copy#units` with `A`'s unit copied
- **WHEN** `B`'s unit is selected and copied
- **THEN** the clipboard holds `B`'s unit alone

### Requirement: [clip.stands] Copying single stands
When stands are selected (`select.click` with Alt), Copy SHALL put one skirmish unit on the
clipboard: the selected stands in selection order, each as the game holds it, named as the unit
of the first of them, with that unit's player and coherency distances (chain 25 mm and spread 229 mm if
it is in close order) and no unit tokens.

#### Scenario: [clip.stands#skinks] Two stands of a skirmish unit
- **GIVEN** a skirmish unit "Skinks" with chain 50 and spread 100, 2 `pinned` tokens and round
  25 mm stands `S1` at (0, 0) with 1 wound, `S2` at (50, 0) and `S3` at (100, 0), with `S3` and
  then `S1` selected with Alt, and the camera's focus at (0, 300)
- **WHEN** "Copy" and then "Paste" are chosen in the "Edit" menu
- **THEN** one `table.paste` adds a skirmish unit "Skinks 2" with chain 50, spread 100 and no
  tokens, whose stands are a copy of `S3` at (50, 300) and a copy of `S1`, with 1 wound, at
  (-50, 300), in that order

#### Scenario: [clip.stands#regiment] A stand of a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, named "Spearmen", with `S2`
  selected with Alt and copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit is a skirmish unit "Spearmen 2" with chain 25 and spread 229 and one
  stand, a copy of `S2`

#### Scenario: [clip.stands#player] A stand of the second player
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, belonging to "Player 2", with `S2`
  selected with Alt and copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit belongs to "Player 2"

### Requirement: [clip.cut] Cutting the selection
"Cut" SHALL do what "Copy" does, then apply one `units.remove`, `stands.remove` or
`loose.remove`, or in terrain mode one `terrain.remove`, naming everything selected, which
clears the selection. Undoing it restores the game and leaves the clipboard as it is.

#### Scenario: [clip.cut#units] Cut a unit and paste it back
- **GIVEN** the game of `clip.copy#units` with `A`'s unit selected and the camera's focus at
  (0, 300)
- **WHEN** "Cut" is chosen in the "Edit" menu, then "Paste"
- **THEN** exactly one `units.remove` naming `A`'s unit is applied, then one `table.paste`
- **AND** the pasted unit has `A`'s unit's name, its stand is at (0, 300), and it is the only
  selected unit

#### Scenario: [clip.cut#terrain] Cut two pieces
- **GIVEN** terrain mode on, with pieces `W` and `H` both selected
- **WHEN** "Cut" is chosen in the "Edit" menu
- **THEN** exactly one `terrain.remove` naming `W` and `H` is applied, no piece is selected, and
  the clipboard holds `W` and `H`

#### Scenario: [clip.cut#undo] Undoing a cut
- **GIVEN** a new game with its unit selected
- **WHEN** the unit is cut, then "Undo" is clicked
- **THEN** the game equals the new game again, and "Paste" in the "Edit" menu is enabled

### Requirement: [clip.paste] Pasting
"Paste" SHALL apply one `table.paste` holding a copy of everything on the clipboard, in its
order, with a new ID for every unit, stand, piece and token. The copies keep everything else
except their positions (`clip.place`), unit names (`clip.names`), objective numbers
(`clip.numbers`), a missing player (`player.paste`) and generals (`troop.paste-general`). They become the only selection. The clipboard is unchanged, so it can be
pasted again.

#### Scenario: [clip.paste#twice] Paste the new game's unit twice
- **GIVEN** a new game whose unit "Unit 1" is copied, with the camera's focus at (300, 200)
- **WHEN** "Paste" is chosen in the "Edit" menu, and then again with the focus at (-300, 200)
- **THEN** two `table.paste` commands are applied, adding "Unit 2" and then "Unit 3", each a
  skirmish unit with chain 25 and spread 229 whose one 25 × 25 mm rect stand faces 0, at
  (300, 200) and then at (-300, 200), every unit and stand with a new 21-character ID
- **AND** "Unit 3" is then the only selected unit

#### Scenario: [clip.paste#tokens] Paste keeps tokens and wounds
- **GIVEN** a unit with 2 `pinned` tokens whose first stand has 3 wounds, copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit has 2 `pinned` tokens and its first stand has 3 wounds

### Requirement: [clip.place] Where a paste goes
Ctrl+V SHALL paste about the table point under the pointer when the pointer is over the table
in the 3D view; "Paste", and Ctrl+V anywhere else, paste about the camera's focus. That point,
each axis rounded to whole mm, is the target. The copies move together by the target minus the
centre of the box around their positions (stand centres, piece and token positions), each axis
rounded to whole mm, halves up, then as `clip.place-units` or `clip.place-clamp` says.

#### Scenario: [clip.place#pointer] Ctrl+V at the pointer
- **GIVEN** the app on Windows with a new game whose unit is copied, the camera's focus at
  (0, 0) and the pointer over table point (200.4, -99.6)
- **WHEN** Ctrl+V is pressed
- **THEN** the pasted stand is at (200, -100)

#### Scenario: [clip.place#off-table] Ctrl+V with the pointer off the table
- **GIVEN** the app on Windows with a new game whose unit is copied, the camera's focus at
  (300, 200) and the pointer over the "Game" button
- **WHEN** Ctrl+V is pressed
- **THEN** the pasted stand is at (300, 200)

#### Scenario: [clip.place#layout] A regiment keeps its layout
- **GIVEN** a game with the regiment of `state.add-unit#regiment` copied, and the camera's
  focus at (-300, 0)
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted regiment's stands are at (-310, 10), (-290, 10) and (-310, -10), all
  facing 0, in that order

### Requirement: [clip.place-units] Pasted units move aside
When a pasted stand would be off the table or overlap a stand of the game, the pasted units
SHALL move together, keeping their layout and facings, by the first free offset that
`state.placement` finds. If there is none, no command is applied and the message "No free
space on the table to paste." is shown.

#### Scenario: [clip.place-units#aside] Pasted onto the original
- **GIVEN** a new game whose unit is copied, with the camera's focus at (0, 0)
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted stand is at (0, -25), touching the first stand

#### Scenario: [clip.place-units#no-room] No room on the table
- **GIVEN** a game whose only stand has a rect base 1829 mm wide and 1219 mm deep at (0, 0),
  its unit copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** no command is applied and the message "No free space on the table to paste." is
  shown

### Requirement: [clip.place-clamp] Pasted terrain and tokens stay on the table
Pasted pieces and loose tokens SHALL NOT move aside. Instead each axis of their offset is
clamped to the whole-mm range that keeps every pasted position on the table
(`terrain.on-table`), as `terrain.move` does. They may land on stands, pieces and tokens.

#### Scenario: [clip.place-clamp#terrain] Two pieces near the east edge
- **GIVEN** terrain mode on, with pieces `H` at (0, 0) and `R` at (100, 0) copied, and the
  camera's focus at (900, 0)
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the copies of `H` and `R` are at (814, 0) and (914, 0), and both are selected

#### Scenario: [clip.place-clamp#token] An objective past the near edge
- **GIVEN** a new game with an objective numbered 1 at (0, 0) copied, and the camera's focus at
  (0, -700)
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted objective is at (0, -609) and is the only selected token

### Requirement: [clip.names] Pasted units get a free name
A pasted unit SHALL keep its name when no unit in the game, nor one pasted before it, has it.
Otherwise its base is the name without a final space and number, and it is named "<base> N",
with N the smallest whole number from 2 up that no such unit has. When that is over 40
characters, the base is cut at its end, then any trailing spaces, to fit.

#### Scenario: [clip.names#numbers] The next free numbers
- **GIVEN** a game whose units are named "Spearmen", "Spearmen 3" and "Archers 2", all copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted units are named "Spearmen 2", "Spearmen 4" and "Archers 3", in that order

#### Scenario: [clip.names#long] A 40-character name
- **GIVEN** a unit named with 40 letters `x`, copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted unit is named with 38 letters `x` followed by " 2"

### Requirement: [clip.numbers] Pasted objectives get a free number
A pasted objective with a number SHALL keep it when no objective in the game, nor one pasted
before it, has it. Otherwise it takes the lowest number from 1 to 99 that none has, or none if
all are taken. Unnumbered objectives and tokens of other kinds keep their number or lack of
one.

#### Scenario: [clip.numbers#objectives] Two objectives and a marker
- **GIVEN** a game with objectives numbered 1 and 3 and a marker numbered 2, all copied
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** the pasted objectives are numbered 2 and 4, and the pasted marker 2

### Requirement: [clip.mode] Pasting switches terrain mode
Pasting pieces SHALL turn terrain mode on, and pasting units or loose tokens SHALL turn it off,
each as the "Terrain" button does, before the copies are selected.

#### Scenario: [clip.mode#to-terrain] Pasting a piece outside terrain mode
- **GIVEN** a new game with its unit selected and a `house` on the clipboard
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** terrain mode is on, the pasted house is the only selected piece, and no unit is
  selected

#### Scenario: [clip.mode#from-terrain] Pasting a unit in terrain mode
- **GIVEN** terrain mode on with a piece selected, and a unit on the clipboard
- **WHEN** "Paste" is chosen in the "Edit" menu
- **THEN** terrain mode is off, the pasted unit is the only selected unit, and no piece is
  selected

### Requirement: [clip.storage] The clipboard is kept in this browser
The clipboard SHALL be kept in `localStorage` under `wargaming.clipboard` as `{ format:
"wargaming-clipboard", version: 1, game?, paste }`, where `paste` is `table.paste` args holding
the copies as copied, and `game` is `"triumph"` for a copy made in a Triumph! game and absent
otherwise (`pack.clipboard`). It survives a reload, "New game" and "Load game…", and a copy made in another
tab replaces it here. A value that is missing, not JSON, or of another shape is an empty
clipboard.

#### Scenario: [clip.storage#format] The stored text
- **GIVEN** a new game whose stand ID is `V1StGXR8_Z5jdHi6B-myT` and whose unit ID is
  `U1nitXq8_Pw3rTz-k7Ld5`, with its unit selected
- **WHEN** "Copy" is chosen in the "Edit" menu
- **THEN** `localStorage["wargaming.clipboard"]` is exactly
  `{"format":"wargaming-clipboard","version":1,"paste":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}],"terrain":[],"looseTokens":[]}}`

#### Scenario: [clip.storage#new-game] Paste into another game
- **GIVEN** a game with a unit "Spearmen" copied
- **WHEN** "New game" is chosen, then "Paste"
- **THEN** the new game has a second unit named "Spearmen"

#### Scenario: [clip.storage#other-tab] A copy in another tab
- **GIVEN** the app with an empty clipboard
- **WHEN** another tab stores the text of `clip.storage#format` under `wargaming.clipboard`
- **THEN** "Paste" in the "Edit" menu is enabled, and choosing it pastes that unit

#### Scenario: [clip.storage#garbage] An unreadable clipboard
- **GIVEN** `localStorage["wargaming.clipboard"]` set, in turn, to `nonsense`, to `{}` and to
  the text of `clip.storage#format` with `"version":2`
- **WHEN** the app loads and Ctrl+V is pressed
- **THEN** each time "Paste" is disabled and no command is applied

### Requirement: [clip.storage-full] A clipboard that can't be stored
When the clipboard can't be written to `localStorage`, Copy and Cut SHALL leave the clipboard
as it was and show the message "Couldn't copy: browser storage is full.", and Cut then removes
nothing.

#### Scenario: [clip.storage-full#cut] Cutting with full storage
- **GIVEN** a new game with its unit selected, a unit "Spearmen" on the clipboard, and storage
  that refuses every write
- **WHEN** "Cut" is chosen in the "Edit" menu
- **THEN** no command is applied, the message "Couldn't copy: browser storage is full." is
  shown, and the clipboard still holds "Spearmen"

### Requirement: [clip.menu] The "Clipboard" section of the Edit menu
The "Edit" menu SHALL begin with a section headed "Clipboard" holding "Cut", "Copy" and "Paste"
with the hints "Ctrl+X", "Ctrl+C" and "Ctrl+V" ("⌘X", "⌘C" and "⌘V" on macOS). Cut and Copy
are enabled when something is selected (in terrain mode, a piece), and Paste when the clipboard
is not empty; all three are disabled while measure mode is on or a path is being drawn.

#### Scenario: [clip.menu#items] Items and hints
- **GIVEN** the app on Windows, and separately on macOS
- **WHEN** the "Edit" menu is opened
- **THEN** it begins with the heading "Clipboard", then "Cut", "Copy" and "Paste", reading
  "Ctrl+X", "Ctrl+C" and "Ctrl+V" on Windows and "⌘X", "⌘C" and "⌘V" on macOS

#### Scenario: [clip.menu#enabled] When the items are enabled
- **GIVEN** a new game with nothing selected and an empty clipboard
- **WHEN** the "Edit" menu is opened; then again after the unit is selected; then after it is
  copied; then after the Ruler tool is turned on
- **THEN** all three are disabled; then "Cut" and "Copy" are enabled and "Paste" disabled; then
  all three are enabled; then all three are disabled

### Requirement: [clip.keys] Ctrl+X, Ctrl+C and Ctrl+V
Ctrl+X, Ctrl+C and Ctrl+V (Cmd on macOS) SHALL do what "Cut", "Copy" and "Paste" do, by the
character typed, upper or lower case, and prevent the browser's own action. A key does nothing,
leaving the browser's action, while its item is disabled, a menu or dialog is open, a form
control has focus, or a drag, turn or box is in progress, and Ctrl+X and Ctrl+C also while text
on the page is selected. Ctrl+X never removes a casualty.

#### Scenario: [clip.keys#windows] Cut and paste with the keys
- **GIVEN** the app on Windows with the game of `clip.copy#units`, `A`'s unit selected, and the
  pointer over table point (0, 300)
- **WHEN** Ctrl+X is pressed, then Ctrl+V
- **THEN** exactly one `units.remove` naming `A`'s unit and then one `table.paste` are applied,
  no `stands.remove` is, the pasted stand is at (0, 300), and both key presses' default actions
  are prevented

#### Scenario: [clip.keys#mac] Cmd on macOS
- **GIVEN** the app on macOS with a new game, its unit selected and an empty clipboard
- **WHEN** Ctrl+C is pressed, then Cmd+C
- **THEN** the clipboard is still empty after Ctrl+C, and holds the unit after Cmd+C

#### Scenario: [clip.keys#paused] Keys paused
- **GIVEN** the app on Windows with a new game, its unit selected and copied
- **WHEN** Ctrl+V is pressed in the "Rename" dialog's Name field; then with measure mode on;
  then while the stand is being left-dragged
- **THEN** no command is applied, and the default action of the first press is not prevented

#### Scenario: [clip.keys#text] Copying text from the page
- **GIVEN** the app on Windows with the Dice panel open after a roll, a new game's unit
  selected, an empty clipboard, and the first roll log line selected as text
- **WHEN** Ctrl+C is pressed
- **THEN** the key press's default action is not prevented, and the clipboard is still empty
