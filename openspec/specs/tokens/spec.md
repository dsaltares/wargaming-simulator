# tokens Specification

## Purpose

Status tokens on units and wound counts on stands: how they are stored in the game state,
changed by commands, edited in the Tokens panel and drawn on the table.

## Requirements

### Requirement: [token.kinds] The token kinds
The token kinds SHALL be, in this order (the *catalogue order*), with these IDs and names:
`activated` Activated, `pinned` Pinned, `suppressed` Suppressed, `shaken` Shaken, `disordered`
Disordered, `fleeing` Fleeing, `charged` Charged, `engaged` Engaged, `overwatch` Overwatch,
`hidden` Hidden, `fatigue` Fatigue, `objective` Objective, `supported` Supported, `screened`
Screened, `garrisoned` Garrisoned and `moved` Moved. Each has its own colour and SVG symbol: no two
share either.

#### Scenario: [token.kinds#catalogue] The catalogue
- **WHEN** the token kinds are listed
- **THEN** there are 16, in the order and with the IDs and names above
- **AND** their 16 colours are distinct and their 16 symbols are distinct

### Requirement: [token.unit-tokens] A unit's tokens
A unit's optional `tokens` field, after `standIds`, SHALL be a non-empty list of `{ kind, count }`, with
`kind` a token kind ID (`token.kinds`) and `count` an integer from 1 to 99. Each kind appears at
most once, and the entries are in catalogue order. A unit without tokens has no `tokens` field.
Decoding text that breaks a rule fails with `invalid-shape` at the offending path.

#### Scenario: [token.unit-tokens#json] A unit with tokens as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"tokens":[{"kind":"activated","count":1},{"kind":"pinned","count":3}]` added after the
  unit's `standIds` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [token.unit-tokens#invalid] Invalid token lists
- **WHEN** that unit's `tokens` is replaced, in turn, by `[]`,
  `[{"kind":"pinned","count":0}]`, `[{"kind":"pinned","count":100}]`,
  `[{"kind":"stunned","count":1}]`,
  `[{"kind":"pinned","count":1},{"kind":"activated","count":1}]` and
  `[{"kind":"pinned","count":1},{"kind":"pinned","count":2}]`, and decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `units.0.tokens`,
  `units.0.tokens.0.count`, `units.0.tokens.0.count`, `units.0.tokens.0.kind`,
  `units.0.tokens.1` and `units.0.tokens.1`

### Requirement: [token.wounds] A stand's wounds
A stand's optional `wounds` field, after `facing`, SHALL be the number of wounds it has taken,
an integer from 1 to 99. A stand without wounds has no `wounds` field. Decoding text that breaks
this rule fails with `invalid-shape` at `stands.<i>.wounds`.

#### Scenario: [token.wounds#json] A stand with wounds as JSON
- **WHEN** the default-game JSON of `state.model#example` with `,"wounds":2` added after the
  stand's `facing` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [token.wounds#invalid] Invalid wounds
- **WHEN** that stand's `wounds` is replaced, in turn, by 0, 100 and 1.5, and decoded
- **THEN** each fails with the error code `invalid-shape` and the path `stands.0.wounds`

### Requirement: [token.optional] Games without tokens are unchanged
A game state, game file or autosave with no tokens and no wounds SHALL decode and encode to
the same text as before tokens existed, so every saved game keeps loading unchanged.

#### Scenario: [token.optional#example] The default game
- **WHEN** a new game with the IDs of `state.model#example` is encoded as JSON
- **THEN** the text is exactly that of `state.model#example`, with no `tokens` or `wounds`

### Requirement: [token.commands] The token commands
The token commands and their `args` SHALL be exactly: `unit.set-token`
`{ unitId, kind, count }`, with `count` an integer from 0 to 99; `stand.set-wounds`
`{ standId, wounds }`, with `wounds` an integer from 0 to 99; and `tokens.clear` `{ kind }`.
`kind` is a token kind ID (`token.kinds`). Other args fail to decode with `invalid-shape` at
the offending path.

#### Scenario: [token.commands#json] The token commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"unit.set-token","args":{"unitId":"U1nitXq8_Pw3rTz-k7Ld5","kind":"pinned","count":2}}`
  - `{"type":"stand.set-wounds","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","wounds":0}}`
  - `{"type":"tokens.clear","args":{"kind":"activated"}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [token.commands#invalid] Out-of-range arguments
- **WHEN** the `unit.set-token` text of `token.commands#json` with `"count":100`, the
  `stand.set-wounds` text with `"wounds":-1`, and the `tokens.clear` text with
  `"kind":"stunned"` are decoded as commands
- **THEN** each fails with the error code `invalid-shape`, at the paths `args.count`,
  `args.wounds` and `args.kind`

### Requirement: [token.set-token] Setting a unit's token count
Applying `unit.set-token` SHALL set the count of `kind` on the unit to `count`, keeping its
tokens in catalogue order; a count of 0 removes the kind, and a unit left with none has no
`tokens` field. Setting the count it already has changes nothing. Nothing else changes. It
fails, changing nothing, with `unit-not-found` for an unknown unit.

#### Scenario: [token.set-token#add] Adding tokens
- **GIVEN** a new game whose unit ID is `U1nitXq8_Pw3rTz-k7Ld5`
- **WHEN** `unit.set-token` of `pinned` with count 2 is applied, then of `activated` with
  count 1
- **THEN** the unit's `tokens` encode as
  `[{"kind":"activated","count":1},{"kind":"pinned","count":2}]`
- **AND** the table, stands and rolls are unchanged

#### Scenario: [token.set-token#remove] Removing the last token
- **GIVEN** the game of `token.set-token#add` after both commands
- **WHEN** `unit.set-token` of `pinned` with count 0 is applied, then of `activated` with
  count 0
- **THEN** after the first the unit's `tokens` encode as `[{"kind":"activated","count":1}]`
- **AND** after the second the game encodes exactly as `state.model#example`

#### Scenario: [token.set-token#unknown] An unknown unit
- **GIVEN** a new game
- **WHEN** `unit.set-token` of `pinned` with count 1 for the unit `BBBBBBBBBBBBBBBBBBBBB` is
  applied
- **THEN** it returns the error code `unit-not-found` and the game is unchanged

### Requirement: [token.set-wounds] Setting a stand's wounds
Applying `stand.set-wounds` SHALL set the stand's wounds to `wounds`; 0 removes the `wounds`
field. Setting the number it already has changes nothing. Nothing else changes, and stands of
any unit and formation may carry wounds. It fails, changing nothing, with `stand-not-found` for
an unknown stand.

#### Scenario: [token.set-wounds#set] Wounding a regiment's stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`
- **WHEN** `stand.set-wounds` of `S5` with 3 is applied
- **THEN** `S5` has 3 wounds, every other stand has none, and no stand has moved
- **AND** after `stand.set-wounds` of `S5` with 0, `S5` has no `wounds` field

#### Scenario: [token.set-wounds#unknown] An unknown stand
- **GIVEN** a new game
- **WHEN** `stand.set-wounds` of the stand `BBBBBBBBBBBBBBBBBBBBB` with 1 is applied
- **THEN** it returns the error code `stand-not-found` and the game is unchanged

### Requirement: [token.clear] Clearing a kind from every unit
Applying `tokens.clear` SHALL remove `kind` from every unit's tokens, as `unit.set-token` with
count 0 would, in one step. Units without it are unchanged. When no unit has it, it succeeds
and changes nothing.

#### Scenario: [token.clear#all] Clearing Activated at the end of a turn
- **GIVEN** a game with units `A` (`activated` 1, `pinned` 2), `B` (`activated` 1) and `C`
  (`shaken` 1)
- **WHEN** `tokens.clear` of `activated` is applied
- **THEN** `A` has only `pinned` 2, `B` has no `tokens` field, and `C` has only `shaken` 1
- **AND** one undo gives back `activated` 1 to both `A` and `B`

#### Scenario: [token.clear#none] Nothing to clear
- **GIVEN** a new game
- **WHEN** `tokens.clear` of `fleeing` is applied
- **THEN** it succeeds and the game is unchanged

### Requirement: [token.follow] Tokens stay with their unit and wounds with their stand
Every other command SHALL keep a unit's tokens on that unit and a stand's wounds on that stand,
wherever it moves or turns, including refilling a gap (`state.refill`), swapping
(`state.swap`), changing formation and renaming. Removing a unit or stand removes its tokens
or wounds with it.

#### Scenario: [token.follow#refill] Wounds follow a stand that refills a gap
- **GIVEN** the unit of `state.refill#order` with `pinned` 1, whose stand `E` has 2 wounds
- **WHEN** `A` and `C` are removed, then the unit is moved by (100, 0)
- **THEN** `E` is at (100, 0) with 2 wounds, `B` and `D` have none, and the unit still has
  `pinned` 1

### Requirement: [token.group] Grouping adds up the absorbed units' tokens
The `unit` in `unit.group`'s args SHALL have no `tokens` field: one fails to decode with
`invalid-shape` at `args.unit.tokens`. The new unit's tokens are, per kind, the sum of the
counts on the units all of whose stands join it, capped at 99. A unit that keeps any stand
keeps its tokens and gives none. Stands keep their wounds.

#### Scenario: [token.group#sum] Two units merge their tokens
- **GIVEN** one-stand units `X` (`activated` 1, `pinned` 2) and `Y` (`pinned` 98), whose stand
  has 1 wound
- **WHEN** their two stands are grouped into a skirmish unit
- **THEN** the new unit has `activated` 1 and `pinned` 99, and `Y`'s stand still has 1 wound

#### Scenario: [token.group#partial] A stand taken from a regiment
- **GIVEN** the game of `state.group#from-regiment` before grouping, with the regiment
  carrying `shaken` 1 and `B`'s unit carrying `hidden` 1
- **WHEN** `B` and `S1` are grouped as a skirmish unit
- **THEN** the new unit has only `hidden` 1, and the regiment still has `shaken` 1

#### Scenario: [token.group#args] Tokens in the args
- **WHEN** the `unit.group` text of `state.unit-commands#json` with
  `,"tokens":[{"kind":"pinned","count":1}]` added after the unit's `standIds` is decoded as a
  command
- **THEN** it fails with the error code `invalid-shape` and the path `args.unit.tokens`

### Requirement: [token.ungroup] Ungrouping copies the tokens
Applying `unit.ungroup` SHALL give every new unit the old unit's tokens, unchanged. Stands
keep their wounds.

#### Scenario: [token.ungroup#copy] A pinned regiment breaks up
- **GIVEN** the unit of `state.ungroup#regiment` with `pinned` 2, whose stand `B` has 1 wound
- **WHEN** it is ungrouped into "Spearmen 1" and "Spearmen 2"
- **THEN** both new units have `pinned` 2, and `B` still has 1 wound

### Requirement: [token.panel] The Tokens panel
The toolbar's "Tokens" button SHALL be a toggle (`aria-pressed`) that opens and closes a panel
named "Tokens", 320 px wide, down the window's right side from the toolbar to the window's
bottom, over the 3D view, which keeps its size. It is closed when the app loads. When the Dice
panel (`dice.panel`) is open too, the Tokens panel sits just left of it. Opening or closing it
changes nothing in the game.

#### Scenario: [token.panel#toggle] Opening and closing the panel
- **GIVEN** the app in a window 1280 × 800 px, with both panels closed
- **WHEN** "Tokens" is clicked
- **THEN** "Tokens" is pressed, the panel is 320 px wide at the window's right edge, and the 3D
  view is still 1280 × 752 px
- **AND** after "Dice" is clicked too, the Dice panel is at the window's right edge, the Tokens
  panel's right edge touches the Dice panel's left edge, and the 3D view is still 1280 × 752 px
- **AND** after "Tokens" is clicked again, the Tokens panel is closed, the Dice panel is still
  open, and no command was applied

### Requirement: [token.panel-unit] The panel edits one selected unit
The panel's unit SHALL be the selected unit when exactly one unit is selected, or the unit of
the selected stands when they all belong to one unit. The panel then shows that unit's name at
its top. With no such unit it reads "Select one unit to edit its tokens.", every "Add" and
"Remove" button is disabled, and there are no wound rows. It follows the selection and works in
measure mode.

#### Scenario: [token.panel-unit#none] No unit selected
- **GIVEN** a new game with the panel open and nothing selected
- **WHEN** the panel is read
- **THEN** it reads "Select one unit to edit its tokens.", and "Add Pinned" is disabled
- **AND** after the unit "Unit 1" is clicked, the panel shows "Unit 1" and "Add Pinned" is
  enabled

#### Scenario: [token.panel-unit#two] Two units selected
- **GIVEN** a game with two units, both selected, and the panel open
- **WHEN** the panel is read
- **THEN** it reads "Select one unit to edit its tokens."

### Requirement: [token.panel-rows] A row per token kind
The panel SHALL show a row for each token kind the pack offers (`pack.tokens`) or some unit of the
game has, in catalogue order, with its symbol, its name,
the panel unit's count of it (0 without one) and buttons "Remove <name>" and "Add <name>".
"Add" applies `unit.set-token` with the count plus one and "Remove" with the count minus one.
"Remove" is disabled at 0 and "Add" at 99.

#### Scenario: [token.panel-rows#add-remove] Adding and removing a pin
- **GIVEN** a new game with the panel open and the unit selected
- **WHEN** "Add Pinned" is clicked twice, then "Remove Pinned" once
- **THEN** three `unit.set-token` commands of `pinned` are applied, with counts 1, 2 and 1 in
  turn, and the Pinned row shows 1
- **AND** "Remove Activated" is disabled

#### Scenario: [token.panel-rows#cap] At 99
- **GIVEN** a game whose only unit has `pinned` 99, selected, with the panel open
- **WHEN** the Pinned row is read
- **THEN** it shows 99, "Add Pinned" is disabled and "Remove Pinned" is enabled

### Requirement: [token.panel-clear] Clearing a kind from the panel
Each kind's row SHALL have a button "Clear <name> from all units", enabled when any unit has
that kind, whatever is selected. It applies one `tokens.clear` of that kind.

#### Scenario: [token.panel-clear#clear] Clearing Activated
- **GIVEN** the game of `token.clear#all` with the panel open and nothing selected
- **WHEN** "Clear Activated from all units" is clicked
- **THEN** exactly one `tokens.clear` of `activated` is applied
- **AND** "Clear Activated from all units" is then disabled, and "Clear Shaken from all
  units" is still enabled

### Requirement: [token.panel-wounds] Wound rows per stand
Below the token rows, for the panel's unit, when the pack has wounds or a stand of the unit does, the
panel SHALL show a "Wounds" heading and one row
per stand, in the unit's `standIds` order, labelled "Stand 1", "Stand 2" and so on, with the
stand's wounds and buttons "Remove wound from Stand <n>" and "Add wound to Stand <n>", which
apply `stand.set-wounds` with one less or one more. "Remove" is disabled at 0 and "Add" at 99.

#### Scenario: [token.panel-wounds#add] Wounding the second stand
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected, with the panel open
- **WHEN** "Add wound to Stand 2" is clicked twice
- **THEN** two `stand.set-wounds` commands of `S2` are applied, with 1 and then 2
- **AND** the panel has 7 wound rows, Stand 2's shows 2 and the others 0

### Requirement: [token.panel-focus] Hovering a wound row outlines its stand
While the pointer is over a stand's wound row, that stand SHALL be drawn with a focus outline,
named `stand-focus:<stand ID>`. No other stand has one, and it goes when the pointer leaves the
row or the panel closes.

#### Scenario: [token.panel-focus#hover] Finding Stand 5
- **GIVEN** the panel of `token.panel-wounds#add`
- **WHEN** the pointer moves over the "Stand 5" row, then off the panel
- **THEN** while over the row `stand-focus:S5` exists and no other `stand-focus:` object does
- **AND** after it leaves, no `stand-focus:` object exists

### Requirement: [token.discs] A unit's tokens are discs behind it
Each token of a unit SHALL be drawn as a disc 25 mm across and 2 mm thick, named
`token:<unit ID>:<kind>`, showing its kind's symbol and colour on top, and its count when above
1. With the unit's centre C and facing (`state.unit-centre`), forward F and right R
(`state.slot-centre`), and b the farthest any of its stands' footprints reaches behind C along
F, the discs sit in catalogue order on the line C − (b + 17.5)·F, 30 mm apart along R, centred.

#### Scenario: [token.discs#row] Two tokens behind a stand
- **GIVEN** a new game whose unit has `activated` 1 and `pinned` 3
- **WHEN** the next frame is rendered
- **THEN** the Activated disc is centred at (-15, -30) and the Pinned disc at (15, -30), within
  0.1 mm, and the Pinned disc shows 3 and the Activated disc no number

#### Scenario: [token.discs#turned] A unit facing east
- **GIVEN** that game with its stand turned to facing 900
- **WHEN** the next frame is rendered
- **THEN** the Activated disc is centred at (-30, 15) and the Pinned disc at (-30, -15), within
  0.1 mm

#### Scenario: [token.discs#regiment] Behind a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout` with `shaken` 1
- **WHEN** the next frame is rendered
- **THEN** its only disc is centred at (25, -80) within 0.1 mm

### Requirement: [token.discs-draw] Discs are drawn like table furniture
A disc SHALL sit on the ground and tilt with it as a stand does (`ground.stands`), and may hang
past the table's edge. It is never picked: pointer presses and hovers go to whatever is under
it. While a unit's drag or turn is previewed, its discs are drawn at the places the previewed
stands give.

#### Scenario: [token.discs-draw#preview] Discs follow a drag preview
- **GIVEN** the game of `token.discs#row`, in the default view
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (100, 0), with the button still held
- **THEN** the Activated disc is centred at (85, -30) within 2 mm

#### Scenario: [token.discs-draw#not-picked] Clicking a disc
- **GIVEN** the game of `token.discs#row`, in the default view, with its unit selected
- **WHEN** the screen point over the centre of the Pinned disc is clicked
- **THEN** nothing is selected, as after a click on empty table

### Requirement: [token.pips] A stand's wounds are a red pip on it
A stand with wounds SHALL be drawn with a red disc 12 mm across, named
`stand-wounds:<stand ID>`, on top of its base at its centre, showing the number of wounds and
turned with the stand. A stand without wounds has none. The pip moves with the stand's drag and
turn previews.

#### Scenario: [token.pips#show] A wounded stand
- **GIVEN** a new game whose stand has 2 wounds
- **WHEN** the next frame is rendered
- **THEN** `stand-wounds:<the stand's ID>` exists, centred over (0, 0), showing 2
- **AND** after `stand.set-wounds` with 0 and the next frame, it no longer exists

### Requirement: [token.label] The unit label lists tokens and wounds
The unit label (`unit.label`) SHALL read the unit's name, " — " and its player's name, with " — out of coherency" when that
applies, then each of the unit's tokens in catalogue order, as its name or, for a count above
1, its name, a space and the count, then "Wounds <n>" when the hovered stand has wounds, then
"Under <name>", or "Under <name> <number>", for each area token covering it (`loose.cover`), in
`looseTokens` order, all joined by " · ".

#### Scenario: [token.label#full] Tokens and wounds
- **GIVEN** the default view of a new game whose unit, "Unit 1", has `pinned` 2 and
  `activated` 1, and whose stand has 1 wound
- **WHEN** the pointer moves over the stand
- **THEN** the label reads "Unit 1 — Player 1 · Activated · Pinned 2 · Wounds 1"

#### Scenario: [token.label#incoherent] Out of coherency with a token
- **GIVEN** the game of `unit.label#incoherent` with "Skinks" carrying `fleeing` 1
- **WHEN** the pointer moves over its first stand
- **THEN** the label reads "Skinks — Player 1 — out of coherency · Fleeing"

#### Scenario: [token.label#covered] Under a blast and smoke
- **GIVEN** the default view of a new game whose unit, "Unit 1", has `pinned` 2, with a blast
  numbered 2 at (30, 0), then an objective at (0, -30) and a smoke at (0, 30), in that order
- **WHEN** the pointer moves over the stand's centre
- **THEN** the label reads "Unit 1 — Player 1 · Pinned 2 · Under Blast 2 · Under Smoke"

### Requirement: [token.panel-close] The Tokens panel stays open until closed
The Tokens panel SHALL have a "Close Tokens" button at its top, which closes it like the
toolbar's "Tokens" button. Presses on the 3D view and Escape do not close it: they work as
usual, so the player can click unit after unit to edit their tokens.

#### Scenario: [token.panel-close#units] Clicking units keeps it open
- **GIVEN** the default view of a game with the one-stand units "Unit 1" (a 25 × 25 mm rect
  stand at (0, 0)) and "Unit 2" (one at (-200, 0)), nothing selected, and the Tokens panel open
- **WHEN** "Unit 1" is clicked, then "Unit 2" is clicked, then Escape is pressed
- **THEN** the panel shows "Unit 1", then "Unit 2", and after Escape nothing is selected and
  the panel is still open
- **AND** after "Close Tokens" is clicked the panel is closed and "Tokens" is not pressed

### Requirement: [token.panel-narrow] One panel at a time in a narrow window
In a window narrower than 960 px, opening the Tokens or the Dice panel SHALL close the other
one if it is open, and if the window narrows below 960 px with both open, the Tokens panel
closes. At 960 px and wider both may be open.

#### Scenario: [token.panel-narrow#swap] Swapping panels at 800 px
- **GIVEN** the app in a window 800 × 800 px with the Tokens panel open
- **WHEN** "Dice" is clicked, then "Tokens" is clicked
- **THEN** after "Dice" the Dice panel is open and the Tokens panel is closed, and after
  "Tokens" the Tokens panel is open and the Dice panel is closed

#### Scenario: [token.panel-narrow#resize] Narrowing with both open
- **GIVEN** the app in a window 960 × 800 px with both panels open
- **WHEN** the window is resized to 959 × 800 px
- **THEN** the Dice panel is open and the Tokens panel is closed
