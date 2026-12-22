# table-setup Specification Delta

## ADDED Requirements

### Requirement: [deploy.triumph-zones] Triumph! deployment zones
"Deployment zones" SHALL be, on the 960 × 640 mm table, two zones 8 MU (160 mm) deep along the
north and south edges, across the table's full width, and the three lines of "Terrain boxes",
whose lines x = ±160 also bound the centre third.

#### Scenario: [deploy.triumph-zones#layout] The zones and lines
- **WHEN** Deployment zones is laid out
- **THEN** its zones are "Deployment Zone A" side `a`, (−480, 160), (480, 160), (480, 320),
  (−480, 320), then "Deployment Zone B" side `b`, (−480, −320), (480, −320), (480, −160),
  (−480, −160)
- **AND** its lines run from (−160, −320) to (−160, 320), from (160, −320) to (160, 320), and
  from (−480, 0) to (480, 0), in that order

## MODIFIED Requirements

### Requirement: [deploy.catalog] The deployment maps
The maps SHALL be in four groups, in this order, each map with a name: "The Old World" (table
1829 × 1219): Open Battle, Flank Attack, Meeting Engagement, Mountain Pass, Break Point,
Command and Control; "Battle March" (table 1118 × 762): Pitched Battle, Close Encounter,
Opposed Flanks, Meeting Engagement, Mountain Pass, Outflank; "Triumph!" (table 960 × 640):
Terrain boxes, Deployment zones; "Grids" (no table size): Halves, Thirds, Quarters, 3 × 2, 3 × 3.

#### Scenario: [deploy.catalog#groups] Groups, maps and mirroring
- **WHEN** the catalogue is listed
- **THEN** it holds the four groups with the maps and table sizes above, in order
- **AND** exactly these maps can be mirrored (`deploy.mirror`): The Old World's Meeting
  Engagement, and Battle March's Close Encounter, Opposed Flanks, Meeting Engagement and
  Outflank

### Requirement: [deploy.lines-geometry] Triumph! and grid lines
A map's lines SHALL run across the whole table they are laid out on, from edge to edge: lines
at a fixed x first, west to east, each from (x, −D/2) to (x, D/2), then lines at a fixed y,
south to north, each from (−W/2, y) to (W/2, y), every value rounded to 0.1 mm. Grids are laid
out on the size chosen with them; maps outside "Triumph!" and "Grids" have no lines.

#### Scenario: [deploy.lines-geometry#triumph] Triumph! terrain boxes
- **WHEN** Terrain boxes is laid out
- **THEN** it has no zones and three lines: x = −160, x = 160 and y = 0, on the 960 × 640 mm
  table

#### Scenario: [deploy.lines-geometry#grids] Grids on a 6 × 4 ft table
- **WHEN** each grid is laid out on a 1829 × 1219 mm table
- **THEN** Halves is y = 0; Thirds is x = −304.8 and x = 304.8; Quarters is x = 0 and y = 0;
  3 × 2 is x = −304.8, x = 304.8 and y = 0; 3 × 3 is x = −304.8, x = 304.8, y = −203.2 and
  y = 203.2
- **AND** Thirds' first line runs from (−304.8, −609.5) to (−304.8, 609.5)
