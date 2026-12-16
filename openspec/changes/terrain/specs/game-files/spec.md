## MODIFIED Requirements

### Requirement: [file.format] A game file holds the whole history
A game file SHALL be JSON text of an object with exactly these fields, in this order:
`format`, the string `"wargaming-game"`; `version`, the integer 1; `initial`, the starting game
state (`state.model`); `commands`, the history's commands in order (`state.command-model`); and
`step`, the current step, an integer from 0 to the number of commands. It is encoded
canonically (`state.canonical`).

#### Scenario: [file.format#example] A saved game as text
- **GIVEN** the new game of `state.model#example`, after a `stand.move` moving
  `V1StGXR8_Z5jdHi6B-myT` to (300, -200) was applied and undone
- **WHEN** the game is saved
- **THEN** the file's text is exactly
  `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]},"commands":[{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}],"step":0}`

#### Scenario: [file.format#step-range] The step can't pass the last command
- **WHEN** the text of `file.format#example` with `"step":2` is decoded as a game file
- **THEN** it fails with the error code `invalid-shape` and the path `step`
