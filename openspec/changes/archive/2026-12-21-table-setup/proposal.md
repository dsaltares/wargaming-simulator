# Proposal

## Why

Every game is played on a 6 × 4 ft table today, and nothing on it shows where each side may
deploy. Games differ: The Old World's pitched battles use 72 × 48" with zones 12" from the
centre line, its Battle March maps use a 44 × 30" table with diagonal, slanted and
quarter-minus-a-circle zones, and Triumph! uses a 48 × 32 MU board split into 3 × 2 terrain
boxes. Players need to pick the table's size and see the deployment zones and dividing lines
on it, as on a real table, before they set out their armies. This is the roadmap's
**Table setup** item. Its first half is in this change, and drawing your own zones and lines
follows in `deployment-drawing`.

## What Changes

- **The table's size can change.** A new `table.setup` command sets the table's width and
  depth (whole mm, 300–3600) and its deployment in one undo step. It is refused when a stand,
  a terrain piece's centre or a loose token would end up off the new table.
- **Deployment is game state.** A new optional `deployment` field holds zones (a name, a side
  A, B or neutral, and a polygon outline) and lines (two points). It is left out when empty,
  so every existing game and exact JSON is unchanged. Zones and lines get IDs, so the drawing
  change can select and edit them.
- **A built-in catalogue of maps.** It has four groups. *The Old World* (72 × 48"): Open
  Battle, Flank Attack (with flank sub-zones), Meeting Engagement (diagonal), Mountain Pass,
  Break Point and Command and Control. *Battle March* (44 × 30"): Pitched Battle, Close
  Encounter, Opposed Flanks, Meeting Engagement, Mountain Pass and Outflank. *Triumph!*
  (960 × 640 mm): the 3 × 2 terrain boxes. *Grids*, for any size: Halves, Thirds, Quarters,
  3 × 2 and 3 × 3. A map that belongs to a game sets its table size. Some maps can be
  mirrored east to west.
- **Table size presets.** 6 × 4 ft, 4 × 4 ft, 3 × 3 ft, 3 × 2 ft, 2 × 2 ft, Battle March
  44 × 30" and Triumph! 960 × 640 mm, or a custom width and depth in the chosen units.
- **A "Table setup" dialog.** Game › Table › "Setup…" opens it. It holds the size, the
  deployment map (or Keep current, or None) and Mirror. Apply makes one command.
- **Drawn on the table.** Zones are tinted in their side's colour (A red, B blue, neutral
  grey), with a solid edge and their name written flat at their centre. Lines are white.
  Both lie on the ground, are cut at the table's edges and are never picked. A
  "Show deployment" toggle in the Table menu hides them and is remembered in this browser.
- **The view follows the table.** Applying a new size frames the new table. Undo and redo
  keep the camera's focus over the table. The dice tray already follows the south edge.

## Out of scope

- Drawing, moving, editing or deleting zones and lines by hand, and showing their distance
  from the table edge. These come in the next change, `deployment-drawing`.
- Keeping stands inside a zone, or warning about stands outside one. Zones are visual only.
- Sides, or assigning units to a side.
- Game packs: the catalogue is built into the app. Packs will supply maps later.
- Scenario rules beyond zones: objectives, special terrain such as Command and Control's
  building, deployment order and turn limits.
- Triumph!'s deployment zones (their depths are not published online), and MU sizes other
  than 20 mm.
- Circles as zone shapes. Close Encounter's 15" circle is cut as a polygon arc.

## Capabilities

### New Capabilities

- `table-setup`: the table size presets, the `table.setup` command, the deployment state
  (zones and lines), the map catalogue and its geometry, mirroring, the "Table setup" dialog,
  drawing zones and lines, the "Show deployment" toggle, and how the view follows a resize.

### Modified Capabilities

- `game-state`: `state.model` allows the optional `deployment` field, and
  `state.command-model` adds `table.setup`.
- `table-mat`: `mat.menu` adds "Setup…" and "Show deployment" to the Table submenu.

## Impact

- `packages/core`: `model/deployment.ts` (zone, line and deployment schemas), an optional
  `deployment` field in `GameStateSchema` and the ID check, a `table-setup` command module,
  and a table-size range shared by the schema and the command.
- `packages/app`: the size presets and map catalogue (`logic/table-setup.ts`), the dialog
  model, `table-setup-dialog.tsx`, the Table submenu, the deployment layer in the renderer,
  the show toggle's storage, and resetting and clamping the camera on resize.
- `docs/roadmap.md`: the **Table setup** item gets the change ID, and `deployment-drawing`
  is added for its second half.
