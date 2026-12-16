## ADDED Requirements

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

## MODIFIED Requirements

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
  three at y = 32, at x = -37, 0 and 37; four at y = 0, at x = -55, -18, 19 and 56 (the
  halves rounded up); and three at y = -32, at x = -37, 0 and 37

#### Scenario: [unit.skirmish-layout#files] Two files
- **GIVEN** a game with no stands and the camera's focus at (0, 0)
- **WHEN** a unit of 5 "Round 25 mm" stands in skirmish with Chain 1 in and Files 2 is added
- **THEN** its stands are at (-18, 19), (19, 19), (-37, -13), (0, -13) and (37, -13)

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

### Requirement: [unit.formation-dialog] Changing a unit's formation
"Formation…" SHALL open a "Formation" dialog with the fields of `unit.formation-fields`,
starting from the unit's formation, with Files limited as `unit.files-range` says and
close order as `unit.mixed-bases` says. For a close-order unit, Skirmish's Files defaults to
the unit's files and "Apply" applies one `unit.formation` with it as `stagger`. For a skirmish
unit, Skirmish shows no Files and "Apply" sends no `stagger`. "Cancel" or Escape applies none.

#### Scenario: [unit.formation-dialog#skirmish] Switch to skirmish
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, selected
- **WHEN** "Formation…" is chosen, "Skirmish" is picked and "Apply" is clicked
- **THEN** Files reads 3 before "Apply", and one `unit.formation` is applied with `stagger` 3
- **AND** the unit is skirmish with `chain` 25 and `spread` 229, its stands where
  `state.set-formation#stagger` puts them

#### Scenario: [unit.formation-dialog#skirmish-stays] Changing coherency moves nothing
- **GIVEN** the skirmish unit of `state.coherency#in`, selected
- **WHEN** "Formation…" is chosen, Spread is set to 10 and "Apply" is clicked
- **THEN** no Files field was shown, one `unit.formation` without `stagger` is applied, `spread`
  is 254 and no stand has moved
