# table-mat Specification

## Purpose

The table mat is the surface the game is played on: grass, dirt, desert, snow and the like. It
is part of the game state, chosen from the "Table" menu, and drawn as a tiled texture.

## Requirements

### Requirement: [mat.catalog] The mats
There SHALL be exactly seven mats, in this order, each with an ID, a name and a base colour:
`grass` "Grass" `#606d30`; `grass-dirt` "Grass and dirt" `#989358`; `forest-floor` "Forest
floor" `#675a4b`; `wasteland` "Wasteland" `#766248`; `desert` "Desert" `#c2a177`; `snow` "Snow"
`#9b9f8e`; `volcanic` "Volcanic" `#2e2e2b`. `grass` is the default.

#### Scenario: [mat.catalog#list] Mat names in order
- **WHEN** the "Table" menu is opened
- **THEN** its mat items read, from top to bottom, "Grass", "Grass and dirt", "Forest floor",
  "Wasteland", "Desert", "Snow" and "Volcanic"

### Requirement: [mat.menu] The Table menu
The "Table" submenu of the toolbar's "Game" menu SHALL hold "Setup…" (`setup.dialog`), a
group headed "Mat" with one radio item per mat (`mat.catalog`), the game's current mat marked,
and the "Show deployment" checkbox item (`deploy.show`). The submenu is enabled at all
times, also in measure mode. Elsewhere, the "Table" menu means this submenu.

#### Scenario: [mat.menu#marked] The current mat is marked
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened and its "Table" submenu is opened
- **THEN** "Grass" is the only marked mat

#### Scenario: [mat.menu#follows-state] The mark follows undo
- **GIVEN** a new game where "Desert" was chosen
- **WHEN** undo is done and the "Table" submenu of the "Game" menu is opened
- **THEN** "Grass" is the only marked mat

#### Scenario: [mat.menu#setup-items] Setup and Show deployment
- **GIVEN** no saved "Show deployment" choice, and a new game with measure mode on
- **WHEN** the "Game" menu is opened and its "Table" submenu is opened
- **THEN** it reads, from top to bottom, "Setup…", the heading "Mat", the seven mats and
  "Show deployment", which is checked, and every item is enabled

### Requirement: [mat.choose] Choosing a mat
Choosing a mat other than the current one SHALL apply exactly one `table.set-mat` command with
that mat, as one undo step. Choosing the current mat SHALL apply no command.

#### Scenario: [mat.choose#desert] Choosing Desert
- **GIVEN** a new game
- **WHEN** "Desert" is chosen in the "Table" menu
- **THEN** exactly one `table.set-mat` command with `mat` `desert` is applied, and the game's
  table mat is `desert`
- **AND** after undo the mat is `grass` again, and after redo it is `desert`

#### Scenario: [mat.choose#same] Choosing the current mat
- **GIVEN** a new game
- **WHEN** "Grass" is chosen in the "Table" menu
- **THEN** no command is applied and the history is unchanged

### Requirement: [mat.render] The table top shows the mat
The table's top face SHALL show its mat's texture, repeated every 300 mm across and 300 mm deep,
starting from the table's south-west corner. The texture is matte and looks the same in the
light and dark themes. The table changes mat by the next rendered frame after its state does,
once that texture has loaded (`mat.fallback`).

#### Scenario: [mat.render#default] A new game shows Grass
- **GIVEN** a new game on a 1829 × 1219 mm table
- **WHEN** the app loads and the Grass texture has loaded
- **THEN** the table's top face shows the `grass` texture, repeated 1829 / 300 times across and
  1219 / 300 times deep

#### Scenario: [mat.render#loaded-game] A loaded game shows its mat
- **GIVEN** a game file whose table mat is `snow`
- **WHEN** it is loaded and the Snow texture has loaded
- **THEN** the table's top face shows the `snow` texture

#### Scenario: [mat.render#theme] The mat ignores the theme
- **GIVEN** a new game whose Grass texture has loaded, in the light theme
- **WHEN** the player chooses Dark in the Theme menu
- **THEN** the table's top face shows the same `grass` texture with the same colour and
  lighting as before

### Requirement: [mat.fallback] A mat's base colour stands in for its texture
While a mat's texture is loading, or if it fails to load, the table's top face SHALL be drawn
in that mat's base colour (`mat.catalog`), with no message. A texture that fails to load is not
retried until the page is reloaded.

#### Scenario: [mat.fallback#failed] A texture that can't load
- **GIVEN** the Desert texture's request fails
- **WHEN** "Desert" is chosen in the "Table" menu
- **THEN** the table's top face is drawn in `#c2a177` with no texture, and no message is shown
- **AND** the game's table mat is `desert`
