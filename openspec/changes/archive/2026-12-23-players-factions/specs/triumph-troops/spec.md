## ADDED Requirements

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

## MODIFIED Requirements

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
