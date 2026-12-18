# Proposal

## Why

The toolbar has grown to 19 text controls. It needs about 1,300 px, so in a narrower window its
right end (Undo, Redo, Reset view, Units, Theme) runs off screen and can't be reached. The Dice
and Tokens panels push the 3D view aside when they open, so the table jumps and shrinks by 320
or 640 px. And edge panning moves the camera whenever the pointer drifts to an edge of the
view, even when the player only meant to reach the toolbar or a panel.

## What Changes

- **A compact icon toolbar.** Eleven icon buttons, each with a tooltip giving its name and
  shortcut, in fixed groups: the "Game" main menu, "Undo", "Redo", an "Add" menu, an "Edit"
  menu, "Ruler", "Range", "Terrain", "Dice", "Tokens" and, at the right end, "Reset view". It
  fits in one 48 px row at every window width from 480 px.
- **Menus by purpose.** "Game" holds New, Save and Load, then the "Table", "Units" and
  "Theme" submenus (formerly menus of their own). "Add" holds "Add unit" and "Add terrain".
  "Edit" holds the "Select" items, "Group", the "Edit unit" submenu, "Edit terrain" and
  "Delete". Every control keeps its label and its enabled rules; the "Select" menu goes away.
- **Panels over the table.** The Dice and Tokens panels slide over the 3D view, which keeps
  its full size. A press on the 3D view, or Escape, closes the Dice panel and does nothing
  else. The Tokens panel stays open while the player clicks units and gets a "Close Tokens"
  button. In a window narrower than 960 px, opening either panel closes the other.
- **"Look at dice" frames the tray in the part of the view the panels leave uncovered.**
- **Camera: drag to pan, edges only while dragging.** Dragging with the middle button, or with
  the left button while Space is held, pans the view by grabbing the table. The screen edges pan
  only during a drag: of a stand, a terrain piece, a selection box or a measurement.

## Out of scope

- Windows narrower than 480 px, touch and trackpad gestures (`shell.browsers`).
- Resizable or movable panels, and remembering which panels were open.
- New keyboard shortcuts, apart from Space for panning. Changing the shortcuts the tooltips
  show.
- Changing what any menu item, dialog or panel does, apart from what is listed above.
- Customising the toolbar, and a "More" overflow menu.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: the toolbar layout (`shell.toolbar`), plus new requirements for its menus
  (`shell.toolbar-menus`), icons and tooltips (`shell.toolbar-icons`) and narrow windows
  (`shell.toolbar-narrow`).
- `game-files`: the "Game" menu's items (`file.menu`).
- `table-mat`: "Table" becomes a submenu of "Game" (`mat.menu`).
- `measuring`: "Units" becomes a submenu of "Game" (`measure.units`).
- `table-view`: the "Select" items move into the "Edit" menu (`select.menu`).
- `dice`: the panel overlays the view (`dice.panel`), closes on a press outside it or on Escape
  (`dice.panel-dismiss`), and "Look at dice" frames the uncovered area (`dice.look`).
- `tokens`: the panel overlays the view (`token.panel`), has a close button
  (`token.panel-close`), and only one panel opens in a narrow window (`token.panel-narrow`).
- `camera`: edge panning only during a drag (`camera.edge-pan`), drag panning
  (`camera.drag-pan`) and its cursor (`camera.drag-pan-cursor`).

## Impact

- `packages/app/src/shell/`: `toolbar.tsx` and every menu and dialog trigger it holds,
  `app.tsx` (panel layout), `dice-panel.tsx` and `tokens-panel.tsx`.
- `packages/app/src/components/ui/`: a vendored shadcn `tooltip` component.
- `packages/app/src/logic/camera.ts` and `camera-input.ts` (drag pan, edge pan gating, framing
  with an inset), and `src/renderer/` input edges for the middle button and Space.
- Browser tests that click toolbar controls now open a menu first. The game state, commands and
  saved games are unchanged.
