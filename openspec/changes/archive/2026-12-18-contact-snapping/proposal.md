# Proposal

## Why

Many rule sets care exactly when units touch. In Triumph, for example, block moves and
deployment rely on elements being front to front, side by side or front to rear, with their
corners lined up. Today a dragged unit only stops short of the stand it would overlap
(`drag.contact`), up to 1 mm short, and nothing lines it up. Getting two units flush and square
means nudging by eye, and the result is never exact.

## What Changes

- **Snap into contact.** While units are dragged, if an edge of a dragged unit ends within
  5 mm of an edge of another unit facing it, the drop snaps so the two edges touch exactly.
  This covers front to front, side to side, back to back, front to rear and front to flank.
  A close-order unit's edges are the sides of its block (its wheel frame). A skirmish unit's
  edges are those of its rect stands. Round and oval stands have none.
- **Square up.** If the facings are up to 5° off from parallel, the snap also turns the
  dragged units so the edges are exactly parallel.
- **Line up along the edge.** Once touching, the dragged edge slides so its ends are flush with
  the other edge's ends, or its midpoint meets the other's midpoint, if that is within 5 mm.
  Otherwise it keeps its place along the edge.
- **Never too aggressive.** A snap only happens within 5 mm and 5°. It never ends on another
  stand or off the table: such a snap is skipped. Holding Ctrl or Cmd during the drag skips
  snapping, and a "Snap" toggle in the toolbar turns it off. The toggle is on by default and
  remembered in the browser.
- **Shift drags snap along their line.** With Shift, only the gap straight ahead or behind
  closes: no turn and no sideways slide.
- **See it.** While a drop is snapped, the stretch where the edges touch is drawn as a contact
  line.
- **One step of history.** Releasing a snapped drag applies one `units.move`. A snap that
  turned uses its new optional `turn` (turn about a point, then move), so undo is one step.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `table-view`: unit drags snap into contact (new `snap.*` requirements). `drag.move`,
  `drag.contact`, `drag.straight` and `drag.distance` now say where snapping applies.
- `game-state`: `units.move` gains an optional `turn` (`state.move-turn`,
  `state.move-turn-errors`), listed in `state.unit-commands`.
- `app-shell`: the toolbar gains the "Snap" toggle (`shell.toolbar`).

## Impact

- `packages/core`: contact edges of a unit, the snap search and `units.move`'s `turn`.
- `packages/app`: drag logic and preview (the drawn units can now turn while dragged), the
  contact line, the "Snap" toggle and its `localStorage` key `wargaming.snap`, and the test
  bridge.
- No new dependencies. Saved games are unchanged. Histories may now hold turning moves.

## Out of scope

- Snapping while wheeling, turning (rotate handle, Q/E) or Alt-dragging single stands.
- Snapping to terrain, to the table edge or to measuring tools.
- Snapping round or oval bases, or to the slots of another regiment (joining a unit).
- Rules checks: the app doesn't decide whether a contact is legal in any game system.
- Changing the snap distance or angle in the app: they are fixed at 5 mm and 5°.
