# Spec Delta

## ADDED Requirements

### Requirement: [state.distance] Distance between footprints and to points
The distance between two stands SHALL be the shortest distance between their footprints
(`state.footprint`), with the closest point on each; from a stand to a table point, the
shortest distance from its footprint to the point. Footprints that touch or share area, and a
point on or inside a footprint, are 0 apart. Distances and points are exact within 0.01 mm.

#### Scenario: [state.distance#rect-round] Square to round, side by side
- **GIVEN** stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at
  (100, 0)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 75 mm, with closest points (12.5, 0) on `A` and (87.5, 0) on `B`, each within
  0.01 mm

#### Scenario: [state.distance#corners] Corner to corner
- **GIVEN** stands `A` and `B`, each with a 25 × 25 mm rect base facing 0, at (0, 0) and
  (100, 100)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 106.066 mm (75·√2) within 0.01 mm, with closest points (12.5, 12.5) on `A` and
  (87.5, 87.5) on `B`

#### Scenario: [state.distance#touching] Touching bases
- **GIVEN** stands `A` (25 × 25 mm rect base) at (0, 0) and `B` (round base, 25 mm across) at
  (25, 0)
- **WHEN** the distance between `A` and `B` is computed
- **THEN** it is 0 within 0.01 mm

#### Scenario: [state.distance#turned-rect] A square turned 45° to a point
- **GIVEN** stand `A` (25 × 25 mm rect base) at (0, 0) facing 450
- **WHEN** the distance from `A` to the point (50, 0) is computed
- **THEN** it is 32.322 mm (50 − 12.5·√2) within 0.01 mm, with the closest point on `A` at
  (17.678, 0)

#### Scenario: [state.distance#oval] An oval facing east to a point
- **GIVEN** stand `A` (oval base 35 mm wide, 60 mm deep) at (0, 0) facing 900
- **WHEN** the distances from `A` to the points (0, 50) and (80, 0) are computed
- **THEN** they are 32.5 mm, with the closest point (0, 17.5), and 50 mm, with the closest
  point (30, 0), each within 0.01 mm

#### Scenario: [state.distance#inside] A point inside a base
- **GIVEN** stand `A` (25 × 25 mm rect base) at (0, 0)
- **WHEN** the distance from `A` to the point (5, 5) is computed
- **THEN** it is 0, and the closest point on `A` is (5, 5)
