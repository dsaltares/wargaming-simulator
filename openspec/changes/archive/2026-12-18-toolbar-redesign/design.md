# Design

## Context

See proposal.md for why. This change builds on `docs/architecture.md` (App: Stack, Shell, the
camera in `logic/camera.ts` and `logic/camera-input.ts`) and replaces these parts of it:

- **Shell.** `toolbar.tsx` today lays out 19 text `Button`s and menus in one flex row. The
  "Game", "Table", "Select", "Edit unit", "Units" and "Theme" menus are each their own
  `DropdownMenu`. The "Add unit", "Group", "Add terrain" and "Edit terrain" buttons are each a
  `DialogTrigger` inside their dialog component.
- **Panels.** `app.tsx` puts `<main aria-label="3D view">` and `SidePanels` side by side in a
  flex row, so an open panel (`dice-panel.tsx`, `tokens-panel.tsx`) narrows the view. The
  rejected alternatives in DICE §7 ("a floating window") and TOK §7 ("a popover closes on every
  table click") are kept apart here: the panels overlay the view but are not popovers.
- **Camera.** `reduceCameraInput` keeps `pointer` (inside the view or null), and
  `edgeDirections` pans whenever it is in a 16 px zone. `frameRect` frames a rectangle in the
  whole viewport. Middle-button presses and Space do nothing today.

## Goals / Non-Goals

**Goals:** a toolbar that never clips; panels that don't resize the WebGL canvas; labels,
enabled rules and dialogs unchanged, so most specs and tests carry over; camera panning that
only happens when the player asks for it.

**Non-Goals:** a responsive overflow algorithm, a mobile layout, changes to dialog contents or
to what the panels hold, a new UI library.

## Decisions

### 1. Fixed groups of 32 px icon buttons (`shell.toolbar`, `shell.toolbar-narrow`)

Eleven controls in a `role="toolbar"` row with `gap-1`, `px-2` and a 1 px vertical
`Separator` (or a bordered gap) between groups: [Game] · [Undo, Redo] · [Add, Edit] · [Ruler,
Range, Terrain] · [Dice, Tokens] · flex spacer · [Reset view]. At 32 px each that is about
11 × 32 + 10 × 4 + 4 separators × 9 + 16 ≈ 444 px, so 480 px has room. The spacer has
`min-w-0`, and the row has `overflow-hidden` as a safety net, never as the mechanism.
Buttons use the vendored `Button` with `size="icon-sm"` (add the size if the vendored file
lacks it) and `variant="ghost"`. Pressed toggles get `aria-pressed` and a visible pressed
style (`aria-pressed:bg-accent`).

Alternatives considered:
- **A priority-plus "More" overflow menu** that hides controls as the window narrows. It keeps
  more one-click controls on wide screens, but every control could then be in one of two places
  depending on width. Tests and players both have to look for it. The human chose fixed groups.
- **Text labels with icons.** Still over 900 px.
- **Horizontal scrolling.** It hides controls, which is the problem this change exists to fix.

### 2. Icons from `lucide-react`; custom SVGs only to fill gaps (`shell.toolbar-icons`)

`lucide-react` (1.91, already a dependency, shadcn's default set) supplies every icon:

| Control | Icon | Control | Icon |
|---|---|---|---|
| Game | `Menu` | Ruler | `Ruler` |
| Undo / Redo | `Undo2` / `Redo2` | Range | `Radius` |
| Add | `Plus` | Terrain | `Mountain` |
| Edit | `Pencil` | Dice | `Dices` |
| Reset view | `House` (the Home key) | Tokens | `Coins` |
| Close Tokens | `X` | | |

Menu items may carry a leading 16 px icon too (`FilePlus`, `Save`, `FolderOpen`, `Grid2x2`,
`SunMoon`, `Users`, `Trees`, `Group`, `UserPen`, `Trash2`). That's optional polish, not
specified. If an icon is ever missing, draw it in `src/components/icons/` as a React component
matching Lucide's grid: a 24 × 24 viewBox, `stroke="currentColor"`, `stroke-width` 2, round
caps and joins, no fill. Icons get `aria-hidden`, and the button's `aria-label` is its label.
The accessible names stay exactly as before, so `getByRole("button", { name: "Ruler" })` still
works.

### 3. Tooltips: vendored shadcn `tooltip` (`shell.toolbar-icons`)

Add `src/components/ui/tooltip.tsx` with `npx shadcn@latest add tooltip` (Radix Tooltip from
the existing `radix-ui` package). One `TooltipProvider` (`delayDuration` 300 ms) goes around
the toolbar. A small `ToolbarButton` component (`shell/toolbar-button.tsx`) takes `label`,
`icon`, an optional `shortcut` and the button props, and renders `Tooltip` > `TooltipTrigger
asChild` > `Button`. Radix doesn't show tooltips on disabled buttons, which get no pointer
events, so a disabled button is wrapped in a `<span tabIndex={-1}>` trigger. The tooltip text
is `label` or `` `${label} (${shortcut})` ``. Shortcut text comes from one pure function,
`logic/shortcut-hints.ts` (`shortcutHint(action, mac)`), which `select.menu` and `file.menu`
hints also use. It's unit tested for both platforms.

Alternative considered: the `title` attribute. It doesn't show on keyboard focus, its delay
can't be set, and its look doesn't follow the theme.

### 4. Menus own their dialogs' open state (`shell.toolbar-menus`, `shell.toolbar-names`)

A `DialogTrigger` inside a `DropdownMenuItem` unmounts with the menu, and Radix's focus return
fights the dialog. So each dialog component (`AddUnitDialog`, `GroupDialog`,
`TerrainGalleryDialog`, `EditTerrainDialog`) becomes controlled: it takes `open` and
`onOpenChange` and drops its trigger. `toolbar.tsx` keeps one `useState` per dialog. The menu
item's `onSelect` sets it, and the dialog renders outside the menu. "Add terrain" still calls
`terrainMode.enter` as it opens. `EditUnitMenu` becomes `EditUnitSubmenu`
(`DropdownMenuSub`), whose `DropdownMenuSubTrigger` is `disabled` by the old rule. Its Rename
and Formation dialogs work the same way.

The "Game" menu folds the old `TableMenu`, `UnitsMenu` and `ThemeMenu` into
`DropdownMenuSub`s that reuse their radio groups. `game-menu.tsx`, `table-menu.tsx`,
`units-menu.tsx` and `theme-menu.tsx` export the groups (`MatRadioGroup`, `UnitsRadioGroup`,
`ThemeRadioGroup`). `select-menu.tsx` becomes the "Select" section of `edit-menu.tsx`. The
"Edit" menu uses `DropdownMenuLabel` headings and `DropdownMenuSeparator`. Delete keeps its
handler.

### 5. Panels overlay the view (`dice.panel`, `token.panel`, `token.panel-narrow`)

The `flex` row becomes a `relative` box. `<main>` fills it, and a `SidePanels` wrapper is
`absolute inset-y-0 right-0 flex`, holding the Tokens `<aside>` and then the Dice `<aside>`,
each `w-80` with `border-l bg-background shadow-lg` and its own `overflow-y-auto`. The canvas
never resizes when a panel opens, so the scene neither re-renders at a new size nor jumps. A
150 ms slide (`translate-x`) is fine, but under `prefers-reduced-motion` the panel just
appears, and nothing waits for the animation.

Only one panel in a narrow window: `dice-store.ts` and `tokens-store.ts` stay separate. A
small `attachPanelWidthRule(dice, tokens, window)` in `shell/` closes the other store on
`open` when `window.innerWidth < 960`, and closes Tokens on `resize` below 960 px with both
open. One place owns the rule, and each store stays ignorant of the other.

Alternatives considered:
- **shadcn `Sheet` (Radix Dialog).** It's modal: it traps focus, blocks the toolbar and adds
  an overlay. The Tokens panel must let the table be clicked, and the toolbar must stay
  usable.
- **Radix `Popover` for Dice.** It brings outside-press handling, but it anchors to its
  trigger, and its "interact outside" also fires for toolbar presses, which must not close it.

### 6. Dismissing the Dice panel (`dice.panel-dismiss`)

`attachDiceDismiss(view, window, dice)` in `shell/` (a thin edge, `{ dispose }`):

- A `pointerdown` listener on the 3D view's `<main>`, in the **capture** phase. When Dice is
  open it calls `preventDefault()` and `stopPropagation()` and closes Dice, so the canvas
  handlers (drag, box select, orbit, drag pan, measure, terrain) never see the press. The
  matching `pointerup` and `click` never start anything, because each edge starts on its own
  `pointerdown`. A swallowed right press must still show no context menu: the canvas's
  existing `contextmenu` handler covers that, and a test checks it.
- A `keydown` listener on `window` in the capture phase, added before the other key edges, for
  Escape only. When Dice is open and no menu or dialog is open (the same check the key edges
  use), it calls `stopImmediatePropagation()` and closes Dice.
- The `wheel` and `pointermove` events aren't touched, so zoom and hover keep working.

The toolbar and Tokens panel sit outside `<main>`, so their presses work as before.

### 7. Framing the tray in the uncovered area (`dice.look`)

`frameRect(rect, viewport, fov, inset = { right: 0 })` gains an inset of covered pixels on the
right, the panels' total width, read from the panel stores (320 px per open panel). It binary
searches the distance, as today, for the smallest distance at which every corner projects
inside `[0, width − inset.right] × [0, height]`. At each candidate distance it puts the focus at
the rect's centre plus `(inset.right / 2) · mmPerPx(distance)` along the camera's right vector,
so the rect's centre projects to the uncovered area's centre. At yaw 0° the right vector is
+x. For points at the focus depth that is exact, which meets `dice.look`'s 2 px. `lookAtTray`
passes the inset, and `camera.initial` and `camera.reset` keep `inset` 0. The result goes
through `clampFocus` like every other pose. The offset (about 160 mm at the framing distance)
stays well inside `camera.pan-bounds`' x limits.

Alternative considered: **a camera view offset** (`PerspectiveCamera.setViewOffset`). It is
exact, but it changes the projection for every other projection-based scenario while it is
set, and the camera model has no lens shift to store it.

### 8. Drag pan and edge pan (`camera.drag-pan`, `camera.drag-pan-cursor`, `camera.edge-pan`)

All pure, in `logic/camera-input.ts` and `logic/camera.ts`:

- `CameraInput` gains `panning: { button, anchor: TablePoint } | null` and `spaceHeld:
  boolean`. A `pointerdown` with button 1, or button 0 with `spaceHeld`, records the anchor:
  the table-plane hit under the pointer, which the edge supplies as orbit and zoom hits already
  are. Each `pointermove` records the current hit. In `stepCamera`,
  `grabPan(params, anchor, hit)` moves the focus by `anchor − hit`, then `clampFocus`. A null
  hit, above the horizon, leaves the focus. This is the classic "grab" pan: re-solving every
  frame against the current camera keeps the anchor under the pointer exactly, with no
  px-to-mm scale to drift.
- `keydown`/`keyup` of `code === "Space"` set `spaceHeld`, and `blur` clears it.
  `camera-input-edge.ts` calls `preventDefault()` on Space while the pointer is over the view,
  so a focused button isn't pressed and the page doesn't scroll. It also calls it on a
  middle-button `pointerdown` to stop Windows autoscroll, and on the `auxclick` that follows.
- Who owns a press: `drag-input-edge.ts`, `measure` and `terrain-input-edge.ts` ignore
  `pointerdown` when `button === 1`, or when `button === 0` and Space is held. The camera
  store exposes `isSpaceHeld()` for them, as Ctrl+left orbit is excluded today.
- Cursor: `table-view.tsx` already derives the cursor from stores. `grabbing` while panning
  and `grab` while Space is held take precedence over `drag.cursor`.
- Edge pan: `edgeDirections` returns `[]` unless `input.edgeDrag` is true. The drag, terrain
  and measure edges set it through a new `CameraEvent` `{ type: "edge-drag", active }` when a
  stand, piece, selection box, ruler or range drag starts and ends: each drags a table point
  that may lie off screen, so pushing toward an edge is deliberate. A turn or wheel doesn't set
  it: panning under the pointer would change the angle it sets.

Alternatives considered:
- **Shift + right-drag, or Alt + left-drag to pan.** Shift-click already adds to the selection
  and Alt-click selects a stand. Space + drag is the Figma, Photoshop and Miro gesture, and it
  needs no free mouse button.
- **Left-drag on empty table pans** (Google Maps). Left-drag on empty table is box select
  (`box.*`).
- **Removing edge pan altogether.** Pushing a unit across a 6 ft table while zoomed in needs
  it, and so does measuring a long range or boxing a spread-out line at that zoom.
- **Edge pan only during a stand or piece drag.** It would drop `select.box#edge-pan` and
  `measure.clamp#edge-pan`, and the stray pans this change removes happen with no button held,
  never during a drag. Figma, Miro and file managers scroll during a marquee too.

## Risks / Trade-offs

- [Many browser tests click a toolbar button that is now a menu item] → add one helper,
  `test/browser/toolbar.ts`: `chooseToolbarItem(screen, "Edit", "Group")`, and
  `…("Game", "Table", "Desert")` for submenus. The first ticket adds it and migrates the
  existing tests in the same PR, so `main` stays green.
- [Radix submenus open on hover and are fiddly in tests] → the helper opens submenus with
  ArrowRight on the focused item.
- [Swallowing the first press feels like a lost click] → the player asked for this (proposal),
  and the panel's slide out shows something happened.
- [Space-held state gets stuck if keyup happens outside the window] → `blur` and
  `visibilitychange` clear it, like held pan keys.
- [The tooltip wrapper span changes the disabled buttons' DOM] → tests query by role and name,
  and the span has no role.

## Migration Plan

No data or storage changes: the game state, saved files, `wargaming.theme`, `wargaming.units`
and autosave are unchanged. Tickets can land in any order that keeps tests green. Toolbar and
menus (with the test helper) come first; panels, dismissing, framing and camera work don't
depend on each other. The archive PR updates `docs/architecture.md` (App Stack: add `tooltip`;
Shell: the toolbar, menus and panels as above; the camera input).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Then narrow the browser window to about 500 px: every toolbar button stays visible, and
hovering one shows its tooltip. Open Dice: the table doesn't move. Click the table: the panel
closes and the selection stays. Open Tokens and click two units: it stays open. Middle-drag, or
hold Space and left-drag, to pan. Resting the pointer at an edge no longer pans, but dragging a
stand, a selection box or a ruler to an edge still does.
