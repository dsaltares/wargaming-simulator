# loose-tokens Specification

## Purpose

Loose tokens: markers such as objectives and area effects that sit on the table on their own,
belonging to no unit. Covers how they are stored and changed by commands, drawn, selected,
moved, labelled, added from the Tokens panel and measured to.

## Requirements

### Requirement: [loose.kinds] Eight loose token kinds
The loose token kinds SHALL be, in this order (the *loose catalogue order*), with these IDs and
names: `objective` Objective, `marker` Marker, `blast` Blast, `fire` Fire, `smoke` Smoke,
`spell` Spell, `poison` Poison and `rubble` Rubble. Each has its own colour and its own symbol,
drawn as an SVG glyph: no two loose kinds share either. Blast, Fire, Smoke, Spell, Poison and
Rubble are *area* kinds; Objective and Marker are not.

#### Scenario: [loose.kinds#catalogue] The catalogue
- **WHEN** the loose token kinds are listed
- **THEN** there are 8, in the order and with the IDs and names above
- **AND** their 8 colours are distinct and their 8 symbols are distinct
- **AND** the area kinds are exactly `blast`, `fire`, `smoke`, `spell`, `poison` and `rubble`

### Requirement: [loose.token] A loose token
A loose token SHALL be `{ id, kind, position: { x, y }, number? }`: `id` as `state.ids` says,
`kind` a loose kind ID (`loose.kinds`), `position` its centre in whole mm, and `number` an
integer from 1 to 99, left out when it has none. Every loose token is a disc 40 mm across.
Decoding text that breaks a rule fails with `invalid-shape` at the offending path.

#### Scenario: [loose.token#json] A numbered objective as JSON
- **WHEN** the text
  `{"id":"L1ooseXq8_Pw3rTz-k7L5","kind":"objective","position":{"x":-300,"y":150},"number":2}`
  is decoded as a loose token and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [loose.token#invalid] Invalid tokens
- **WHEN** that token's `"number":2` is replaced, in turn, by `"number":0` and `"number":100`,
  its `"kind":"objective"` by `"kind":"crater"`, and its `"x":-300` by `"x":-300.5`, and each
  is decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `number`, `number`,
  `kind` and `position.x`

### Requirement: [loose.state] The game state's loose tokens
A game state's optional `looseTokens` field, after `rolls`, SHALL be a non-empty list of loose
tokens in drawing order, later ones on top. A game with none has no `looseTokens` field. A
loose token's ID differs from every stand's, unit's, terrain piece's and other loose token's.
Decoding text that breaks a rule fails with `invalid-shape` at the offending path.

#### Scenario: [loose.state#json] A game with a loose token as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"looseTokens":[{"id":"L1ooseXq8_Pw3rTz-k7L5","kind":"objective","position":{"x":-300,"y":150},"number":2}]`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [loose.state#invalid] Invalid lists
- **WHEN** that game's `looseTokens` is replaced, in turn, by `[]`, and by a list whose only
  token has the ID `V1StGXR8_Z5jdHi6B-myT` of the game's stand, and each is decoded
- **THEN** each fails with the error code `invalid-shape`, at the paths `looseTokens` and
  `looseTokens.0.id`

#### Scenario: [loose.state#none] A game without loose tokens
- **WHEN** a new game with the IDs of `state.model#example` is encoded as JSON
- **THEN** the text is exactly that of `state.model#example`, with no `looseTokens`

### Requirement: [loose.commands] The loose token commands
The loose token commands and their `args` SHALL be exactly: `loose.add` `{ token }`, with
`token` a loose token (`loose.token`); `loose.move` `{ tokenIds, by: { x, y } }`, with `by` in
whole mm; `loose.set-number` `{ tokenId, number }`, with `number` an integer from 0 to 99; and
`loose.remove` `{ tokenIds }`. Other args fail to decode with `invalid-shape` at the offending
path.

#### Scenario: [loose.commands#json] The loose token commands as JSON
- **WHEN** each of these texts is decoded as a command and encoded again
  - `{"type":"loose.add","args":{"token":{"id":"B1astXq8_Pw3rTz-k7Ld5","kind":"blast","position":{"x":100,"y":0}}}}`
  - `{"type":"loose.move","args":{"tokenIds":["B1astXq8_Pw3rTz-k7Ld5"],"by":{"x":10,"y":-5}}}`
  - `{"type":"loose.set-number","args":{"tokenId":"B1astXq8_Pw3rTz-k7Ld5","number":0}}`
  - `{"type":"loose.remove","args":{"tokenIds":["B1astXq8_Pw3rTz-k7Ld5"]}}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [loose.commands#invalid] Invalid arguments
- **WHEN** the `loose.set-number` text of `loose.commands#json` with `"number":100`, the
  `loose.move` text with `"x":1.5`, and the `loose.add` text with `"kind":"crater"` are decoded
  as commands
- **THEN** each fails with the error code `invalid-shape`, at the paths `args.number`,
  `args.by.x` and `args.token.kind`

### Requirement: [loose.add] Adding a loose token
Applying `loose.add` SHALL append the token to `looseTokens`, creating the field if needed.
Nothing else changes. It fails, changing nothing, with `duplicate-id` when a stand, unit,
terrain piece or loose token already has the token's ID, and with `off-table` when its position
is off the table: -width / 2 ≤ x ≤ width / 2 and -depth / 2 ≤ y ≤ depth / 2 must hold.

#### Scenario: [loose.add#append] Two tokens in order
- **GIVEN** a new game
- **WHEN** an objective `O` at (914, -609) and then a blast `X` at (0, 0) are added
- **THEN** `looseTokens` holds `O` then `X`, and the table, terrain, stands, units and rolls
  are unchanged
- **AND** after two undos the game encodes exactly as `state.model#example`

#### Scenario: [loose.add#errors] Duplicate and off-table tokens
- **GIVEN** a new game with a loose token `O` at (0, 0)
- **WHEN** a token with `O`'s ID is added, a token with the stand's ID is added, and a new
  token at (915, 0) is added
- **THEN** they fail with `duplicate-id`, `duplicate-id` and `off-table`, and `looseTokens`
  holds only `O`

### Requirement: [loose.unique-ids] Loose token IDs are in use
Every command that adds a stand, unit or terrain piece SHALL treat the IDs of loose tokens as
in use, failing with `duplicate-id` as it does for an ID already in the game.

#### Scenario: [loose.unique-ids#terrain-and-unit] Reusing a loose token's ID
- **GIVEN** a new game with a loose token `O`
- **WHEN** a `wood` terrain piece with `O`'s ID is added, and a unit whose ID is `O`'s is added
  with `unit.add`
- **THEN** both fail with `duplicate-id`, and the game is unchanged

### Requirement: [loose.move] Moving loose tokens
Applying `loose.move` SHALL move every listed token by the offset, each axis of the offset
first cut toward 0 to the largest that keeps every listed token's position on the table.
Tokens never block, and are never blocked by, stands, terrain or each other. It fails, moving
nothing, with `loose-not-found` for an unknown token and with `invalid-loose-list` for an
empty list or a repeated ID.

#### Scenario: [loose.move#clamped] Two tokens against the east edge
- **GIVEN** a game with loose tokens `A` at (800, 0) and `B` at (0, 100)
- **WHEN** both are moved by (200, -50)
- **THEN** `A` is at (914, -50) and `B` at (114, 50)

#### Scenario: [loose.move#over-stand] Onto a stand
- **GIVEN** a new game with a blast `X` at (100, 0)
- **WHEN** `X` is moved by (-100, 0)
- **THEN** `X` is at (0, 0), and the stand is unchanged at (0, 0)

#### Scenario: [loose.move#errors] Bad lists
- **GIVEN** a game with one loose token `A`
- **WHEN** it is moved with the lists [], [`A`, `A`] and [`A`, `C`]
- **THEN** they fail with `invalid-loose-list`, `invalid-loose-list` and `loose-not-found`,
  and `A` has not moved

### Requirement: [loose.set-number] Setting a token's number
Applying `loose.set-number` SHALL set the token's number to `number`; 0 removes the `number`
field. Setting the number it already has changes nothing. Nothing else changes. It fails,
changing nothing, with `loose-not-found` for an unknown token.

#### Scenario: [loose.set-number#set] Numbering and un-numbering
- **GIVEN** a game with a loose token `M` of kind `marker` and no number
- **WHEN** `loose.set-number` of `M` with 5 is applied, then with 5 again, then with 0
- **THEN** after the first `M` has number 5, after the second the game is unchanged, and after
  the third `M` has no `number` field

#### Scenario: [loose.set-number#unknown] An unknown token
- **GIVEN** a new game
- **WHEN** `loose.set-number` of the token `BBBBBBBBBBBBBBBBBBBBB` with 1 is applied
- **THEN** it returns the error code `loose-not-found` and the game is unchanged

### Requirement: [loose.remove] Removing loose tokens
Applying `loose.remove` SHALL remove every listed token and keep the others in their order; a
game left with none has no `looseTokens` field. It fails, removing nothing, with
`loose-not-found` for an unknown token and with `invalid-loose-list` for an empty list or a
repeated ID.

#### Scenario: [loose.remove#two] Remove two of three
- **GIVEN** a new game with loose tokens `A`, `B` and `C`, in that order
- **WHEN** `A` and `C` are removed
- **THEN** `looseTokens` holds only `B`
- **AND** after `B` is removed too, the game has no `looseTokens` field

#### Scenario: [loose.remove#errors] Bad lists
- **GIVEN** a game with one loose token `A`
- **WHEN** it is removed with the lists [], [`A`, `A`] and [`A`, `C`]
- **THEN** they fail with `invalid-loose-list`, `invalid-loose-list` and `loose-not-found`,
  and `A` is still there

### Requirement: [loose.cover] Area tokens cover the stands under them
A stand SHALL be *covered* by a loose token of an area kind when the stand's footprint and the
token's disc (a circle 40 mm across at its position) overlap as `state.overlap` says: touching
is not covering. Objective and Marker tokens cover nothing. Coverage is never stored.

#### Scenario: [loose.cover#blast] A blast over three stands
- **GIVEN** a game with a blast `X` at (0, 0) and 25 × 25 mm rect stands `A` at (30, 0), `B`
  at (0, 32.5) and `C` at (-31, -31), all facing 0
- **WHEN** the covered stands are worked out
- **THEN** `A` is covered by `X`, `B` (touching the disc) is not, and `C` (whose corner is
  26.2 mm from `X`'s centre) is not

#### Scenario: [loose.cover#objective] An objective covers nothing
- **GIVEN** the game of `loose.cover#blast` with `X` of kind `objective` instead
- **WHEN** the covered stands are worked out
- **THEN** no stand is covered

### Requirement: [loose.cover-outline] Covered stands are outlined
Each covered stand SHALL be drawn with an outline named `stand-covered:<stand ID>`, in a colour
of its own. While a loose token or a stand is dragged, coverage follows the previewed
positions.

#### Scenario: [loose.cover-outline#show] Outlines follow the game
- **GIVEN** the default view of the game of `loose.cover#blast`
- **WHEN** the next frame is rendered, then `X` is moved by (0, 50) and the next frame is
  rendered
- **THEN** first `stand-covered:A` exists and no other `stand-covered:` object does
- **AND** then `stand-covered:B` exists and no other `stand-covered:` object does

#### Scenario: [loose.cover-outline#drag] Outlines follow a drag preview
- **GIVEN** the default view of the game of `loose.cover#blast`
- **WHEN** `X` is left-dragged from its centre to the screen point over table point (0, 50),
  with the button still held
- **THEN** `stand-covered:B` exists and no other `stand-covered:` object does

### Requirement: [loose.render] Loose tokens are discs on the ground
Each loose token SHALL be drawn as a disc 40 mm across and 1 mm thick, named
`loose:<token ID>`, showing its kind's symbol and colour on top, and its number when it has
one. It lies on the ground under its centre and tilts with it as a stand does (`ground.stands`),
may hang past the table's edge, and is hidden under any stand base standing on it. A token's
drag preview moves its disc.

#### Scenario: [loose.render#disc] A numbered objective
- **GIVEN** a new game with an objective at (200, 100) with number 2
- **WHEN** the next frame is rendered
- **THEN** its `loose:` disc is centred at (200, 100) within 0.1 mm, 40 mm across, and shows 2
- **AND** after `loose.set-number` with 0 and the next frame, it shows no number

#### Scenario: [loose.render#slope] A token on a hill
- **GIVEN** a game with the hill of `ground.height#profile` and a loose token at (0, 170)
- **WHEN** the next frame is rendered
- **THEN** its disc's bottom centre is at height 20 within 0.1 mm, and its up direction leans
  toward +y by 33.7° within 0.5°

### Requirement: [loose.select] Selecting loose tokens
Outside measure and terrain modes, a left click on a loose token with no stand at that point
SHALL make it the only selected token; with Shift, add it to the selected tokens or remove it.
A token replaces a unit or stand selection, and a unit or stand replaces a token selection. A
stand under the pointer wins over a token, and a later token wins over an earlier one. Box
select and Select all never select tokens and replace a token selection.

#### Scenario: [loose.select#click] Building a token selection
- **GIVEN** the default view of a new game, whose 25 × 25 mm stand `A` at (0, 0) has its unit
  selected, with an objective `O` at (200, 0) and a blast `X` at (-200, 0)
- **WHEN** `O` is clicked, `X` is Shift+clicked, `O` is Shift+clicked, then `A` is clicked,
  then `O` is Shift+clicked
- **THEN** after each click the selection is the tokens {`O`}, then {`O`, `X`}, then {`X`},
  then `A`'s unit, then the tokens {`O`}
- **AND** no command has been applied

#### Scenario: [loose.select#under-stand] A stand on a token wins
- **GIVEN** the default view of a new game with an objective `O` at (0, 0), under the 25 × 25
  mm stand
- **WHEN** the screen point over table point (0, 0) is clicked, then the one over (0, 17)
- **THEN** first the stand's unit is selected, then the token `O` alone

#### Scenario: [loose.select#box-and-all] Box and Select all ignore tokens
- **GIVEN** the game of `loose.select#click` with the tokens {`O`, `X`} selected
- **WHEN** a box is dragged with Shift held around `O` alone, then `O` is clicked and Ctrl+A
  (Cmd+A on macOS) is pressed
- **THEN** after the box nothing is selected, and after Ctrl+A the selection is `A`'s unit

#### Scenario: [loose.select#modes] Modes don't select tokens
- **GIVEN** the game of `loose.select#click` with nothing selected
- **WHEN** the Ruler tool is turned on and `O` is clicked, then measure mode is turned off,
  terrain mode is turned on and `O` is clicked
- **THEN** nothing is selected

### Requirement: [loose.highlight] Selected tokens are outlined
Each selected loose token SHALL be drawn with an outline named `loose-selected:<token ID>` in
the selection colour. A token selection shows no rotate or wheel handle, and Q and E do
nothing to it.

#### Scenario: [loose.highlight#outline] One token selected
- **GIVEN** the game of `loose.select#click` with the token `O` selected
- **WHEN** the next frame is rendered and E is pressed
- **THEN** `loose-selected:O` exists and no other `loose-selected:` or `stand-selected:` object
  does, no `rotate-handle` or `wheel-handle:` object exists, and no command is applied

### Requirement: [loose.drag] Dragging moves the selected tokens
Outside measure and terrain modes, pressing the left button without Ctrl on a loose token as
`loose.select` picks it, then moving, SHALL drag the selected tokens; an unselected token first becomes the only
selected token or, with Shift, is added to them. The grabbed point stays under the pointer.
Releasing applies one `loose.move` naming every selected token, with the offset in whole mm.
Escape or a release without movement applies nothing.

#### Scenario: [loose.drag#move] Dragging an unselected token
- **GIVEN** the default view of the game of `loose.select#click` with `A`'s unit selected
- **WHEN** `X` is left-dragged from its centre to the screen point over table point
  (-100, 100) and released
- **THEN** exactly one `loose.move` of [`X`] by (100, 100) is applied, `X` is at (-100, 100),
  and the selection is the token `X`

#### Scenario: [loose.drag#two] Two tokens over a stand
- **GIVEN** the game of `loose.select#click` with the tokens {`O`, `X`} selected
- **WHEN** `X` is left-dragged from its centre to the screen point over table point (0, 0),
  passing over `A`, and released
- **THEN** exactly one `loose.move` of [`O`, `X`] by (200, 0) is applied, `X` is at (0, 0)
  and `O` at (400, 0), and `A` has not moved

#### Scenario: [loose.drag#escape] Escape cancels
- **GIVEN** the game of `loose.select#click`
- **WHEN** `X` is left-dragged from its centre to the screen point over table point (-100, 0)
  and Escape is pressed before release
- **THEN** no command is applied and `X` is drawn at (-200, 0) again

### Requirement: [loose.label] Hovering a token shows its name
While the pointer is over a loose token with no stand at that point, and no drag, turn or box is
in progress, a label (`data-testid="loose-label"`) SHALL read the token's kind name, followed
by a space and its number when it has one, centred over the token on screen. It is hidden
otherwise.

#### Scenario: [loose.label#hover] Names on hover
- **GIVEN** the default view of the game of `loose.select#click`, with `O` numbered 2
- **WHEN** the pointer moves over `O`, then over `X`, then over empty table
- **THEN** the label reads "Objective 2", then "Blast", and is then hidden

### Requirement: [loose.panel-add] Adding tokens from the Tokens panel
At its foot, the Tokens panel SHALL show an "On the table" heading and a row per loose kind, in
loose catalogue order, with its symbol and an always enabled "Add <name>" button. It applies
one `loose.add` with a new ID at the camera's focus, each axis rounded to whole mm, then
clamped to the whole mm on the table. A new Objective gets the lowest number from 1 to 99 no objective has,
or none; others get none. The new token becomes the only one selected.

#### Scenario: [loose.panel-add#objective] Adding objectives and a blast
- **GIVEN** a new game with the panel open, nothing selected, and the camera's focus at
  (300.4, 199.6)
- **WHEN** "Add Objective" is clicked, then "Add Blast"
- **THEN** two `loose.add` commands are applied: an objective at (300, 200) with number 1 and a
  new 21-character ID, then a blast at (300, 200) with no number
- **AND** the selection is then the blast alone, and after one undo nothing is selected

#### Scenario: [loose.panel-add#next-number] The lowest free number
- **GIVEN** a game with objectives numbered 1 and 3, an unnumbered objective and a marker
  numbered 2, with the panel open
- **WHEN** "Add Objective" is clicked
- **THEN** the new objective has number 2

#### Scenario: [loose.panel-add#off-table] A focus past the near edge
- **GIVEN** a new game with the panel open and the camera's focus at (0, -700)
- **WHEN** "Add Marker" is clicked
- **THEN** the new marker is at (0, -609)

### Requirement: [loose.panel-number] Changing a token's number from the panel
With exactly one loose token selected, the "On the table" section SHALL show its label text
(`loose.label`) and a "Number" row with its number, or "None", and buttons "Lower number" and
"Raise number", which apply `loose.set-number` with one less or one more. "Lower" is disabled
with no number and "Raise" at 99. Otherwise the row is not shown.

#### Scenario: [loose.panel-number#raise-lower] Renumbering an objective
- **GIVEN** a game with an objective `O` numbered 2, selected, with the panel open
- **WHEN** "Raise number" is clicked, then "Lower number" three times
- **THEN** four `loose.set-number` commands of `O` are applied, with 3, 2, 1 and 0 in turn
- **AND** the section then reads "Objective", the Number row shows "None", and "Lower number"
  is disabled

#### Scenario: [loose.panel-number#two] Two tokens selected
- **GIVEN** the game of `loose.select#click` with the tokens {`O`, `X`} selected and the panel
  open
- **WHEN** the panel is read
- **THEN** it has no "Number" row and no "Raise number" button

### Requirement: [loose.measure] Measuring to a loose token
Wherever `measure.ruler` and `measure.range` treat a press or an end over a stand, a loose
token picked as `loose.select` says SHALL be treated the same way, its disc being its
footprint. A ruler end over the token the drag started on is the table point under the pointer.

#### Scenario: [loose.measure#ruler] Point to a token's edge
- **GIVEN** a game with no stands and a loose token at (100, 0), in the close view (focus
  (0, 0), distance 500 mm, yaw 0°, pitch 0°), units Inches, and the Ruler tool on
- **WHEN** the left button is pressed over table point (−21.6, 0), moved to the one over
  (100, 0) and released
- **THEN** the ruler runs from (−21.6, 0) to (80, 0), each end within 1 mm, and its label reads
  `4.0"`

#### Scenario: [loose.measure#range] Range ring around a token
- **GIVEN** a game with no stands and a loose token at (0, 0), in the close view (focus (0, 0),
  distance 500 mm, yaw 0°, pitch 0°), units Inches, and the Range tool on
- **WHEN** the left button is pressed over the token's centre, moved to the screen point over
  table point (0, 121.6) and released
- **THEN** the label reads `4.0"`, and the ring is a circle centred at (0, 0) with radius
  121.6 mm, within 1 mm
