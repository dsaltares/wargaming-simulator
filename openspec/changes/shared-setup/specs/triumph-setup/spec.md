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
