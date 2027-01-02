# App (`packages/app`)

What you can't see from one file: constraints, traps and where the decisions are. Names after
"Designs" are changes in `openspec/changes/archive/*-<name>/design.md`, which also hold the
alternatives that were rejected.

## Pages

Designs: accounts, google-sign-in, game-lobby.

- The two tables are `lazy` routes, so other pages load neither Three.js nor the WebSocket client.
- `/play` makes no request to `/api/`, so nothing under it may call `useSessionStatus`.
- If the server doesn't answer, the player counts as signed out.
- `?next=` and an invite's secret travel in the address through sign-in and sign-up. Check `next`
  with `logic/next-path.ts`, and drop the secret from the address after joining.

## Stores and packs

Designs: game-packs, triumph-troops, toolbar-redesign.

- `createViewStore` notifies only when a field changes; Zustand's own `createStore` always does,
  and passes the state to listeners. Wrap a listener with optional arguments:
  `store.subscribe(() => invalidate())`. A selector that builds a list needs `useShallow`.
- Stores that hold IDs (selection, terrain, armies) prune what leaves the game.
- What a pack lacks is hidden, not disabled. What a game already has still shows.
- "Units" in a name (`units-store.ts`) means inches and centimetres. Modules about game units are
  `unit-…` or `formation-…`.

## Input

Designs: box-select, movement-feedback, measuring, terrain, toolbar-redesign.

- Input comes from DOM events on the canvas and our own raycasting. R3F's pointer events are off.
- Measure mode and terrain mode switch the stand tools off through each edge's `enabled()`. A
  drag, turn or box in progress is `busy()`, which pauses keys, undo and redo.
- Keys for moving and turning go by `event.code`, shortcuts such as Ctrl+Z by `event.key`. Every
  key handler skips events that belong to menus, dialogs and fields (`key-owners.ts`).
- Alt `keyup` is prevented over the canvas, or Firefox on Windows opens its menu bar.

## Drawing

Designs: stands-on-the-table, terrain, tokens, table-setup, table-mat.

- Core `(x, y)` is Three `(x, 0, −y)`, and `rotation.y = −facing · π / 1800`. Tests find objects by
  name (`stand:<id>`, `terrain:<id>`), so keep the names.
- One `useFrame` runs every edge's `update(dt)` and changes Three objects directly. Components
  subscribe only to their own entity.
- A new part drawn on a stand must join `DRAWN_PARTS` in `stand-mesh.tsx`, or drag and turn
  previews leave it behind.
- Overlays draw with `depthTest: false` and a high `renderOrder`, so that hills don't hide them.
  Names of deployment zones don't: pieces should cover them.
- What lies on the table drapes over `groundHeight` with a small lift per index, which prevents
  flicker. What can hang over an edge is clipped with `useEdgePlanes`.
- Textures and models come from caches that never retry, and something stands in while they load or
  if they fail. Don't load them with Suspense: it hides the table.
- Scatter and tumbling dice are seeded from the state, so all players see the same.

### Lighting

Designs: better-lighting.

- The 3D view ignores the theme. Only the HTML around and over it follows it.
- `shadowMap.autoUpdate` is off; `shadow-update.ts` asks for a redraw when a caster moved. New
  meshes set `castShadow` and `receiveShadow` themselves, and overlays set neither. Clipped
  materials set `clipShadows`.
- While bounced light is on, `scene.environment` is null, since the probe grid holds the sky.
- Advanced lighting is opt-in through `App`'s props, which keeps browser tests fast.
  `/play?lighting=basic` turns it off for the end-to-end tests.

## Toolbar, menus and panels

Designs: toolbar-redesign, triumph-setup, triumph-list-import.

- The toolbar is full at 480 px. New actions go in menus. Tokens and Armies share one place, and a
  narrow window shows one panel (`panel-width-rule.ts`). Panels lie over the canvas: it never
  resizes.
- A dialog opened from a menu item renders outside the menu, or it unmounts with the item.
- Autosave is opt-in. Only `play-page.tsx` passes it, so tests and shared tables never touch the
  player's own game.
- Triumph!'s terrain cards and texts are our own drawings and words, never the publisher's.

## Shared tables in the app

Designs: shared-table, server-dice.

- `logic/shared-game.ts` shows the server's history with one's own pending changes on top. Hashes
  are compared with the server's history, never with what is shown.
- An action that changes the game checks `canChange()` first, and a drag ends when
  `onOthersChanged` says another player changed what it holds.
- `onApplied` also fires for other players' commands, but not for catching up, nor for confirmations
  other than those of one's own rolls.
- Roll with the store's `roll()`, never `dispatch`. At a shared table its callback runs later, when
  whoever asked may be gone, or never, if the roll is refused.
