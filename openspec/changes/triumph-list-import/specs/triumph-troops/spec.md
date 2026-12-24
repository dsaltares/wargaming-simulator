## ADDED Requirements

### Requirement: [troop.listed] What a stand keeps of its list
A `troop`'s fields from an army list SHALL be `halfPoints`, a whole number from 1 to 20, what the stand is worth
in half points, absent when that is its type's cost (`army.points`); `ally`, exactly `true`, for a stand of an
allied contingent; `battleLine`, `all` or `half`, for one of an entry that is battle line wholly or by half; and
`note`, 1 to 120 characters without spaces at its ends. Like the rest of the troop, they stay with the stand.

#### Scenario: [troop.listed#json] A listed stand as JSON
- **WHEN** the default-game JSON of `state.model#example` with
  `,"troop":{"type":"knights","general":true,"halfPoints":7,"ally":true,"battleLine":"half","note":"Noble knights"}`
  added after the stand's `facing` is decoded as a game state and encoded again
- **THEN** it decodes successfully and encodes back to exactly the same text

#### Scenario: [troop.listed#invalid] Invalid fields
- **WHEN** that text is decoded with, in turn, `"halfPoints":8`, `"halfPoints":0`, `"ally":false`,
  `"battleLine":"none"` and `"note":""` instead
- **THEN** each fails with the error code `invalid-shape`, at the paths `stands.0.troop.halfPoints`,
  `stands.0.troop.halfPoints`, `stands.0.troop.ally`, `stands.0.troop.battleLine` and `stands.0.troop.note`

## MODIFIED Requirements

### Requirement: [troop.state] A stand's troop
A stand's optional `troop` field, its last, SHALL be exactly
`{ type, general?, halfPoints?, ally?, battleLine?, note? }`: `type` a troop type ID (`troop.types`),
`general` exactly `true` for a general and absent otherwise, and the rest as in `troop.listed`. A stand
without a troop type has no `troop` field. Decoding text that breaks this fails with
`invalid-shape` at the offending path. The stand's base isn't checked against its type, nor the
number of generals in a game.

#### Scenario: [troop.state#json] Stands with troops as JSON
- **WHEN** the default-game JSON of `state.model#example` with each of these added after the
  stand's `facing` is decoded as a game state and encoded again
  - `,"troop":{"type":"knights"}`
  - `,"wounds":2,"troop":{"type":"spear","general":true}`
- **THEN** each decodes successfully and encodes back to exactly the same text

#### Scenario: [troop.state#invalid] Invalid troops
- **WHEN** the stand's `troop` is, in turn, `{"type":"ninjas"}`, `{"type":"spear","general":false}`
  and `{"general":true}`, and the text is decoded as a game state
- **THEN** each fails with the error code `invalid-shape`, at the paths `stands.0.troop.type`,
  `stands.0.troop.general` and `stands.0.troop.type`
