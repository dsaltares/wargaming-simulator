# Proposal

## Why

Triumph! has twelve types of terrain. The app offers six pieces for it, under Generic's names and
at sizes the rules don't allow, and has no coast, marsh, village, dunes, oasis, steep hill or
wooded hill, nor any piece made to lie against the table's edge. A legal Triumph! table can't be
set up. This is the terrain half of that; `triumph-terrain-wizard` then rolls for it and places it.

## What Changes

- **Nine new kinds of terrain,** in the "Nature" tab of every game: Steep hill, Wooded hill, Marsh,
  Dunes, Oasis, Village, Coast, Small bridge and Ford. The last two are the crossing points of a
  stream.
- **Edge pieces.** A new outline, "Half oval", has a flat side. Such a piece is added with that side
  on the nearest table edge, snaps back to it when dragged near, and stays on it when resized. An
  edge hill is cut off at the flat side, as if it went on beyond the table.
- **Coasts** run along a whole table edge. The player picks the edge and the depth.
- **Triumph!'s own names and types.** Its gallery reads "Gentle hill", "Woods", "Ploughed field" and
  "Stream", with "Open", "Difficult" or "Impassable" in place of Generic's categories.
- **Triumph!'s legal sizes.** An area is Small or Large and Ordinary or Edge, and its size is checked
  against the rulebook's table, by its real shape. Streams, coasts and roads have their own limits.
- **Crest lines** are drawn on the hills of a Triumph! game, because its rules use them.

### The rulebook's types

| Triumph! | Kind | | Triumph! | Kind |
|---|---|---|---|---|
| Gentle hill | `hill` | | Village | `village` (new) |
| Steep hill | `steep-hill` (new) | | Dune | `dunes` (new) |
| Wooded hill | `wooded-hill` (new) | | Oasis | `oasis` (new) |
| Rough | `rough` | | Coast | `coast` (new) |
| Ploughed field | `field` | | Stream | `river` |
| Woods | `wood` | | Road through a piece | `road` |
| Marsh | `marsh` (new) | | Crossing points | `bridge-small`, `ford` (new) |

## Out of scope

- Rolling for terrain, choosing it, terrain cards and placing by them: `triumph-terrain-wizard`.
- Checking a game's terrain as a whole: how many pieces are large, whether they overlap, or how many
  crossings a stream has. The wizard only makes legal tables; by hand, the players decide.
- What terrain does to movement, combat or line of sight.
- Changing pieces already on a table. A piece whose size isn't legal stays until it is edited.
- Coasts and edge pieces following the table when it is resized.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `terrain`: the new kinds, the outlines with a flat side, their looks, and resizing them.
- `terrain-tools`: adding, editing and dragging edge pieces and coasts.
- `game-packs`: Triumph!'s terrain, names, types, sizes and crest lines.

## Impact

- `packages/core`: the terrain catalogue, outlines, size limits, ground height and `terrain.resize`.
- `packages/app`: the gallery, the "Edit terrain" dialog, dragging terrain, nine new looks with
  thumbnails, and a few more CC0 models.
- Files and autosaves from before this change load unchanged.
