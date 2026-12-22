# measuring Specification Delta

## MODIFIED Requirements

### Requirement: [measure.format] Distances read in tenths of the chosen unit
A distance label SHALL show the distance in the chosen unit rounded to the nearest tenth with
`Math.round` (halves up), always with one decimal: inches as the number followed by `"` (1 in =
25.4 mm), centimetres as the number followed by a space and `cm`, and MU (`pack.units`, 1 MU =
20 mm) as the number followed by a space and `MU`.

#### Scenario: [measure.format#values] Formatted distances
- **WHEN** 0, 89, 304.8 and 1000 mm are formatted
- **THEN** in Inches they read `0.0"`, `3.5"`, `12.0"` and `39.4"`
- **AND** in Centimetres they read `0.0 cm`, `8.9 cm`, `30.5 cm` and `100.0 cm`
- **AND** in MU they read `0.0 MU`, `4.5 MU`, `15.2 MU` and `50.0 MU`
