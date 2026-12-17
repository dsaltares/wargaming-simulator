## ADDED Requirements

### Requirement: [state.turn-aligned] Turned and wheeled units stay aligned
After `unit.rotate` or `units.wheel`, each close-order unit's first stand and every skirmish
stand SHALL lie within 0.05 mm per axis of its exact turned centre (`state.turn-point` before
rounding), and every other close-order stand within 0.05 mm per axis of its exact centre laid
out from the first stand (`state.slot-centre` before rounding). Neighbours in a regiment are then in
line to within 0.1 mm per axis, however often it is turned.

#### Scenario: [state.turn-aligned#wheel] A rank wheeled 30° keeps tenths
- **GIVEN** the rank of `state.wheel-units#right`
- **WHEN** it is wheeled about its `right` pivot by 300
- **THEN** `A`, `B` and `C` are at (2.1, 32.9), (23.8, 20.4) and (45.4, 7.9), each facing 300
  (`B` and `C` are 25 mm and 50 mm from `A` along R = (0.866, -0.5), to within 0.05 mm)

#### Scenario: [state.turn-aligned#sweep] Every turn leaves the regiment in line
- **GIVEN** a close-order unit with 5 files of ten 25 × 25 mm rect stands facing 0: `S1` to `S5`
  at (0, 0), (25, 0), (50, 0), (75, 0) and (100, 0), and `S6` to `S10` 25 mm behind them
- **WHEN**, each time from that start, it is wheeled about its `right` pivot by every turn from
  -1800 to 1800, and turned with `unit.rotate` to every facing from 0 to 3599
- **THEN** after each, every stand's offset from its left neighbour is 25 mm along R, and from
  the stand in front of it 25 mm along -F, each within 0.1 mm per axis

#### Scenario: [state.turn-aligned#repeat] Wheeling again and again doesn't drift
- **GIVEN** the unit of `state.turn-aligned#sweep`
- **WHEN** it is wheeled about its `left` pivot by 77, 36 times in a row
- **THEN** after every wheel its stands are in line as `state.turn-aligned#sweep` says, and
  after the last one they all face 2772
