# Proposal

## Why

Regiment games play by reforming units and removing casualties every turn. Today the
"Formation…" dialog changes a unit's formation but keeps its front-left stand fixed and can't
change its facing. A casualty is removed by Alt-clicking a stand and pressing Delete, one at a
time. In The Old World and Warhammer Armies Project a unit reforms about its centre and may
face any direction, and casualties come off the back. The roadmap's next item, **Reform and
casualties**, closes that gap for the solo sandbox.

## What Changes

- **Reform about the centre.** A new `unit.reform` command re-forms a unit around its centre
  instead of its front-left stand. It can switch between close order and skirmish, change the
  files, and face the unit front, left, right or back, all as one history step. A unit that
  would land on another unit or off the table moves aside, as grouping does.
- **Redress a skirmish unit.** Reforming a skirmish unit that stays skirmish can lay its stands
  out again in a tidy staggered block about its centre, or leave them where they are and only
  change the chain and spread.
- **"Reform…" replaces "Formation…"** in the "Edit unit" menu. Its dialog keeps the formation
  fields and adds Face (Front, Left, Right, Back) and, for a skirmish unit staying skirmish,
  "Redress the stands".
- **Remove a casualty.** "Remove a casualty" in "Edit unit", and the X key, remove the selected
  unit's last stand: the rear rank, from its right end, for a regiment.
- **Remove several casualties.** "Remove casualties…" asks for a count, from 1 to the unit's
  stand count, and removes that many of the unit's last stands in one step. Removing every
  stand removes the unit, as Delete does.
- The old `unit.formation` command stays, so saved games and autosaves still replay.

## Out of scope

- Models within a stand. In the games this app plays, a stand with several models is removed
  whole, so a casualty is always a whole stand. Wounds on stands (`token.wounds`) already cover
  models with several wounds.
- Choosing which stands are the casualties other than the last ones. Alt-click and Delete
  still remove a chosen stand.
- Free facings in a reform (other than the four quarters), and reforming several units at once.
- A preview of the reform on the table before it is applied.
- Rules that limit reforming (moves left, march, Leadership tests) and a casualty log.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `game-state`: adds `state.reform` (the `unit.reform` command) and its errors.
  `state.unit-commands` lists the new command, and `state.placement` covers it.
- `unit-tools`: `unit.edit-menu` holds the new items. `unit.formation-dialog` becomes the
  "Reform" dialog. New requirements cover the Face field, redressing a skirmish unit, and both
  ways to remove casualties.
- `app-shell`: `shell.toolbar-menus` reads the new "Edit unit" items.

## Impact

- `packages/core`: a new `commands/unit-reform.ts` and its dispatch, and a close-order layout
  placed from a centre in `model/formation.ts`.
- `packages/app`: `formation-dialog.tsx` becomes the reform dialog, `logic/unit-form.ts` gains
  Face and Redress, plus a new casualties dialog, the X key in `stand-keys-edge.ts`, a shortcut
  hint and the "Edit unit" submenu items.
- `docs/roadmap.md`: the **Reform and casualties** item gets the change ID.
