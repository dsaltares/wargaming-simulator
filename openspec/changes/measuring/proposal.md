# Proposal

## Why

Players can place, move and turn stands, but they can't tell how far apart anything is. Every
wargame turn needs distances: how far a stand moves, whether a target is in range, whether a
charge reaches. A ruler and a range ring are the last pieces a solo OPR game needs, after dice.

## What Changes

- **Measure mode** with two tools, **Ruler** and **Range**, switched on and off by toolbar
  buttons and by the M and R keys (by physical position). While it is on, the left button
  only measures: it never selects, moves or turns stands. The camera works as usual.
- **Ruler:** a left-drag measures from where it starts to where it ends. An end over a stand
  sits on that stand's base edge, at the point closest to the other end. Over empty table it is
  that table point. So one gesture measures point to point, base edge to point, and base edge to
  base edge. A line between the two points and a distance label show while dragging and stay
  after release.
- **Range:** a left-drag from a stand draws a ring around it: the base outline grown by the
  distance to the pointer. From empty table the ring is a circle. The ring is labelled with its
  distance.
- One measurement at a time. It stays until the next one starts, a click without a drag, or
  Escape. Leaving measure mode clears it. The free end stops at the table edge.
- **Units:** a "Units" menu offers Inches and Centimetres. The default is inches, and the
  choice is remembered in the browser like the theme. Labels show tenths: `12.3"` or `31.2 cm`.
- **Core geometry:** the distance between two footprints, and between a footprint and a point,
  with the closest points. Later rules (charges, coherency, ranges) can reuse it.
- The toolbar gains "Ruler", "Range" and "Units". The rotate handle is hidden, and selection,
  turning and deleting are paused, while measure mode is on.

**Out of scope:** several rulers at once; measuring in base widths or other game units (data
packs); measuring height or line of sight; arcs and templates; snapping to base corners or
mid-points; rulers shared with other players or saved with the game; measuring while moving a
stand (a ghost of where it started is on the roadmap); touch and trackpad gestures.

## Capabilities

### New Capabilities
- `measuring`: measure mode, the Ruler and Range tools, their labels, units and the saved
  unit choice.

### Modified Capabilities
- `game-state`: the distance between footprints and from a footprint to a point (`state.distance`).
- `app-shell`: the toolbar layout (`shell.toolbar`) gains "Ruler", "Range" and "Units"; the
  "Delete" button and keys are paused in measure mode (`delete.selected`).
- `table-view`: selecting, dragging, turning and the cursor behave differently in measure mode
  (`select.click`, `drag.move`, `drag.cursor`, `rotate.handle`, `rotate.keys`).

## Impact

- `packages/core`: a new `model/distance.ts` (GJK distance), with the support functions shared
  with `model/overlap.ts`. No new commands, and the game state's shape is unchanged.
- `packages/app`: measure logic (`logic/measure.ts`, `logic/units.ts`), a measure input edge,
  ruler and ring rendering with a DOM label, toolbar buttons and a Units menu. The test bridge
  gains `getMeasurement()`.
- No new runtime dependencies. No server, Docker or CI changes.
