# clipboard Specification Delta

## MODIFIED Requirements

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
