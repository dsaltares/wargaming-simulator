## MODIFIED Requirements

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
