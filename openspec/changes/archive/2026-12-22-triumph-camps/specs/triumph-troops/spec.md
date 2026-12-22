## MODIFIED Requirements

### Requirement: [troop.art] Stands show their type's art
A stand with a `troop` SHALL be drawn with its type's art, or its type's general's art for a
general, flat on top of its base, named `stand-art:<stand ID>`. The art spans the base's width
and depth with its top edge at the stand's front, and moves and turns with the stand, previews
included. The base's colour and front marker show through where the art is transparent. A stand
with neither a `troop` nor a `camp` (`camp.art`) has none.

#### Scenario: [troop.art#place] A turned stand's art
- **GIVEN** a Triumph! game with a stand of the troop `{ type: "knights" }` and a 40 × 30 mm base
  at (100, 0) facing 900
- **WHEN** the art has loaded and the next frame is rendered
- **THEN** `stand-art:<the stand's ID>` shows the art of `knights`, and spans x 85 to 115 and
  y -20 to 20, within 0.1 mm, on the base's top face
- **AND** the art's top edge is on the stand's east side, where its front marker is

#### Scenario: [troop.art#general] The general's art
- **GIVEN** that game, with the art loaded
- **WHEN** `stand.set-general` with `true` is applied to the stand and that art has loaded
- **THEN** `stand-art:<the stand's ID>` shows the general's art of `knights`

#### Scenario: [troop.art#none] A stand without a troop
- **GIVEN** a new Generic game
- **WHEN** the next frame is rendered
- **THEN** there is no object named `stand-art:<the stand's ID>`
