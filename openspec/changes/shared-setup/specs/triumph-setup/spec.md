# Spec Delta

## MODIFIED Requirements

### Requirement: [battle.state] The deployment's progress in the game state
A game state's optional `battle` field, after `players` and before `game`, SHALL be exactly
`{ advantage, armies?, flankMarches, lateCamps, step }`. `advantage` is `a` (the far player) or `b` (the near
one). `armies` is as in `prep.fields`, every field answered. `flankMarches` and `lateCamps` are each `[]`, `["a"]`, `["b"]` or
`["a","b"]`. `step` is a step that `battle.steps` gives for these values, or `done`. Anything else fails to decode with
`invalid-shape` at the offending path.

#### Scenario: [battle.state#json] A deployment as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"battle":{"advantage":"b","flankMarches":["a"],"lateCamps":[],"step":"first-camp"},"game":"triumph"`
  added after `rolls` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text
- **AND** so does the text with
  `"armies":{"a":{"invasion":3,"maneuver":1,"topographies":["steppe"]},"b":{"invasion":1,"maneuver":2,"topographies":["dry"]}},`
  added after the `advantage`

#### Scenario: [battle.state#invalid] Invalid values
- **WHEN** that text is decoded with `"advantage":1`, with `"flankMarches":["b","a"]`, with
  `"lateCamps":["a","a"]` and with `"step":"lunch"` instead
- **THEN** each fails with the error code `invalid-shape`, at a path that starts with
  `battle.advantage`, `battle.flankMarches`, `battle.lateCamps` and `battle.step`

#### Scenario: [battle.state#step] A step the order doesn't have
- **WHEN** that text is decoded with `"step":"late-first-camp"`, and, separately, with
  `"lateCamps":["a"]` and its step left as `first-camp`
- **THEN** both fail with the error code `invalid-shape` and the path `battle.step`

### Requirement: [battle.command] The command that sets the progress
The `battle.set` command `{ battle }`, with `battle` as in `battle.state`, SHALL replace the game's
`battle`, or add it, and change nothing else. It fails only when the game has a `setup` (`prep.state`), with
`setup-in-progress`, changing nothing. Other args fail to decode with `invalid-shape` at the offending path.

#### Scenario: [battle.command#json] The command as JSON
- **WHEN** `{"type":"battle.set","args":{"battle":{"advantage":"a","flankMarches":[],"lateCamps":["b"],"step":"second-camp"}}}`
  is decoded as a command and encoded again; and `{"type":"battle.set","args":{}}` is decoded
- **THEN** the first decodes successfully and encodes back to exactly the same text, and the second
  fails with the error code `invalid-shape` and the path `args.battle`

#### Scenario: [battle.command#undo] Setting and undoing
- **GIVEN** a new Triumph! game
- **WHEN** `battle.set` is applied with the step `first-camp`, then with the step `second-camp`, both
  with `advantage` `a` and empty lists, and then two undos are done
- **THEN** the step is `first-camp` after the first undo, and the state has no `battle` field after the
  second

#### Scenario: [battle.command#setup] While the battle is being set up
- **GIVEN** a Triumph! game whose setup is at `topography`
- **WHEN** `battle.set` is applied with the step `second-camp`, `advantage` `a` and empty lists
- **THEN** it returns `setup-in-progress`, and the game still has that `setup` and no `battle`
