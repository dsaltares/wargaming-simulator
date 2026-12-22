# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Geometry** (`placement.ts`),
**Selection is units, stands or loose tokens**, **Terrain in the app**, the **Edges**
(`game-keys-edge.ts`, `key-owners.ts`), **Stores** and the **Shell**'s "Edit" menu. What this
change relies on:

- `unit.add`, `terrain.add` and `loose.add` each add one thing, checked against `idsInUse`.
  Three separate commands per paste would make several undo steps.
- `findFreeOffset(state, stands)` already moves any set of stands as a block on the 5 mm grid
  (`state.placement`). `placeNewUnit` uses it for "Add unit".
- `clampTableOffset(table, points, by)` (`model/table-offset.ts`) is the whole-mm clamp that
  `terrain.move` and `loose.move` share.
- `nextObjectiveNumber` (`logic/loose-panel.ts`) and `defaultUnitName` (`logic/unit-names.ts`)
  pick free numbers and names for things added from the app.
- `gameShortcut` maps Ctrl/Cmd letters by `event.key`, and `attachGameKeys` skips events that
  `keyBelongsElsewhere` gives to menus, dialogs and form controls, or that arrive while
  `busy()`.
- The X casualty key in `stand-keys-edge.ts` matches `event.code === "KeyX"` without looking at
  modifiers, so Ctrl+X would also remove a casualty today.

## Goals / Non-Goals

**Goals:**
- A paste is one command and one undo step, so undo, redo, save, load, autosave and later
  online play need nothing new. The command carries the final positions, names and IDs.
- Every choice a paste makes (anchor, offset, clamp, names, numbers, new IDs) is a pure
  function in `src/logic/`, unit-tested without a browser.
- One clipboard shape that is both what is stored and what is pasted.

**Non-Goals:**
- The system clipboard (`navigator.clipboard`, `copy`/`paste` DOM events).
- Any change to how existing add or remove commands behave.

## Decisions

### 1. One `table.paste` command (`clip.command`, `clip.apply`, `state.command-model`)

- `core/src/commands/table-paste.ts`: `TablePasteArgsSchema = z.strictObject({ units:
  z.array(UnitAddArgsSchema), terrain: z.array(TerrainPieceSchema), looseTokens:
  z.array(LooseTokenSchema) })` with a `refine` at the object's own path (`args`) rejecting three
  empty lists. `apply` folds the existing `apply` functions of `unit-add`, `terrain-add` and
  `loose-add` over the entries in that order, threading the state, and returns the first error
  unchanged. Each step checks IDs against the state so far, so an ID repeated inside one paste
  fails with `duplicate-id`, and a stand overlapping an earlier pasted one with
  `stand-overlap`. Added to `CommandSchema` and the exhaustive switch in `apply-command.ts`.
- It is a `table.*` command because it adds to the table as a whole. It does no placement: the
  app sends final positions, as it does for `unit.add`.
- *Alternatives:* one command per kind (`units.add`, `terrain.add-many`, `loose.add-many`):
  three schemas for one idea, and the clipboard would need a union anyway. A generic
  `batch { commands }`: the history has no compound commands, and a batch of any commands is
  harder to check and review. Making placement part of the command: the paste location depends
  on the camera and pointer, which are view state.

### 2. The clipboard is `table.paste` args with a header (`clip.storage`)

- `app/src/logic/clipboard.ts`: `ClipboardSchema = z.strictObject({ format:
  z.literal("wargaming-clipboard"), version: z.literal(1), paste: TablePasteArgsSchema })`,
  `readClipboard(text | null): TablePasteArgs | null` (through `decodeJson`, never throws:
  missing, not JSON, or the wrong shape all give `null`), and `encodeClipboard(paste)`.
  Copies are stored as copied, with their old IDs and positions; everything else is decided at
  paste time.
- `app/src/renderer/clipboard-store.ts` (`createClipboardStore(storage, window)`): `get()`,
  `set(paste)` and `subscribe`. It writes `localStorage["wargaming.clipboard"]` on `set` and
  re-reads on the window's `storage` event for that key, so a copy in another tab enables
  "Paste" here. `App` takes the `Storage` to use, as autosave does. Browser tests pass an
  in-memory one, or a cleared `localStorage`.
- *Alternatives:* in-memory only: lost on reload, and no copying between tabs or between a
  saved game and a new one. The system clipboard: `navigator.clipboard.readText()` prompts for
  permission in Chrome and shows a "Paste" popup in Firefox and Safari when called from a menu
  item. Only the keyboard `paste` event avoids that, so the menu item and the keys would
  behave differently.

### 3. Copying is a pure function of the selection (`clip.copy`, `clip.stands`)

`copySelection(game, selection, terrainSelection, terrainMode): TablePasteArgs | null` in
`logic/clipboard.ts`:
- Units: the selected unit IDs, sorted into game order, each as `{ unit, stands }` with its
  stands in `standIds` order.
- Stands (Alt): one `{ unit, stands }` whose `unit` is `{ id: <first stand's unit ID>, name,
  formation: { type: "skirmish", chain, spread } }`. The name and coherency come from the first
  stand's unit. When that unit is in close order (Alt can pick a regiment's stand), the
  distances are 25 and 229 mm, the skirmish defaults of "Add unit" (`unit-form.ts`). The
  stands keep `wounds`, and the unit has no `tokens`.
- *Alternative:* pasting a regiment's stands as a close-order unit: the files and slot layout
  of a partial regiment are undefined, and its stands may not form a valid block.
- Loose tokens: the selected ones in `looseTokens` order. Terrain: the selected pieces in
  `terrain` order.

### 4. Pasting is a pure plan, then one dispatch (`clip.paste`, `clip.place`, `clip.place-units`, `clip.place-clamp`, `clip.names`, `clip.numbers`)

`pastePlan(game, clipboard, target, newId): TablePasteArgs | "no-room"` in
`logic/clipboard.ts`, with `newId` injected so tests pin IDs:
1. **Anchor.** The centre of the axis-aligned box around every stand centre, piece position
   and token position on the clipboard. `offset = roundMm(target − anchor)` per axis, with
   `target` already rounded to whole mm. A whole-mm offset keeps stand positions on the 0.1 mm
   grid, and moving every stand of a close-order unit by the same offset keeps it in formation
   (the same argument as `units.move`).
2. **Units.** Move every stand by `offset`, then `findFreeOffset(game, movedStands)` for the
   whole block (the pasted stands have new IDs, so they never count as "others"); `null` →
   `"no-room"`, and the shell shows the toast.
3. **Terrain and tokens.** `clampTableOffset(game.table, positions, offset)`.
4. **New IDs.** Every unit, stand, piece and token gets `newId()`. `standIds` is rewritten
   through the stand map.
5. **Names.** `pastedName(name, taken)` in `logic/unit-names.ts`: keep `name` if it is not in
   `taken`. Otherwise strip `/ \d+$/` to get the base, pick the smallest N ≥ 2 with
   `"<base> N"` free, and if that is longer than 40 characters cut the base and `trimEnd` it.
   `taken` starts as the game's unit names and grows with each pasted unit.
6. **Numbers.** Numbered objectives keep their number unless it is taken, and otherwise take
   the lowest free 1–99, generalising `nextObjectiveNumber` to a `taken` set that grows as
   tokens are pasted. Others are unchanged.

The shell's `pasteClipboard(target)` runs the plan, switches terrain mode first
(`switchTerrainMode(stores, kind === "terrain")`, `clip.mode`), dispatches one `table.paste`,
and sets the selection (units, loose, or the terrain store's selection) to the new IDs.
`cutSelection()` stores the copy, then dispatches the same remove command "Delete" uses
(`logic/delete-selected.ts`, or `terrain.remove` in terrain mode).

*Alternatives:* anchoring on the bounding box of footprints rather than centres: it needs
per-shape extents for pieces and stands. Centres are enough to land the group under the
pointer, and they keep the scenarios simple. Moving terrain aside like units: terrain may
overlap anything, so there is nothing to avoid.

### 5. Shortcuts and the pointer (`clip.keys`, `clip.place`)

- `logic/game-keys.ts`: `GameShortcut` gains `"cut" | "copy" | "paste"` for `x`, `c` and `v`.
  This is still by `event.key`, so the letters follow the layout.
- `attachGameKeys` gets the actions through `ShellShortcuts` (`onCut`, `onCopy`, `onPaste`),
  which the shell sets to `undefined` when the item is disabled, so the browser keeps the key.
  `onCut` and `onCopy` are also left out while `document.getSelection()` holds a non-collapsed
  range, so text on the page copies normally.
- `stand-keys-edge.ts` ignores X while Ctrl or Meta is held (`unit.casualty`), so Ctrl+X
  never removes a casualty.
- **Where Ctrl+V pastes.** `renderer/pointer-point.ts` (`attachPointerPoint(canvas, picker)`)
  keeps the last `pointermove` client point over the canvas and forgets it on `pointerleave`.
  `tableAt()` returns `picker.tableAt(point)` or `null`. `onPaste` from the keys uses that,
  falling back to the camera's focus. The menu item always uses the focus.
- *Alternatives:* reading the hover store: it holds the hovered stand, not a table point.
  Listening for `copy`/`paste` DOM events: they fire only with focus in the document, and give
  nothing the keydown path lacks, since the system clipboard is not used.

### 6. The "Clipboard" section of the Edit menu (`clip.menu`, `shell.toolbar-menus`)

`edit-menu.tsx` gets a first `DropdownMenuLabel` "Clipboard" with three items and
`DropdownMenuShortcut` hints from `shortcutHint("cut" | "copy" | "paste", mac)`. Enabled: Cut
and Copy when `copySelection(...) !== null`, and Paste when the clipboard store is non-empty.
All three are off in measure mode or while a path is drawn. The toolbar does not change.

### 7. Test bridge

`window.__wargaming.getClipboard()` returns the stored `TablePasteArgs` or `null`, so browser
tests can check "the clipboard holds …" without parsing storage.

## Risks / Trade-offs

- **[A huge clipboard fills `localStorage`]** → An army of a few hundred stands is tens of
  kilobytes, far below the ~5 MB quota that autosave shares. A failed write keeps the old
  clipboard, shows a toast, and stops a Cut before its remove (`clip.storage-full`).
- **[A stale clipboard after the game rules change]** → The clipboard is versioned. A version
  the app can't read is an empty clipboard, never an error.
- **[Two tabs copy at once]** → The last write wins, as with any shared clipboard.
- **[Pasting into a smaller table]** → Units go through `findFreeOffset`, which also keeps them
  on the table. Pieces and tokens are clamped. A clipboard group wider than the table pastes
  with its far pieces clamped to the edge, which is acceptable for terrain and tokens.
- **[Ctrl+X used to remove a casualty]** → It no longer does. Plain X is unchanged.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Then select the starting unit, press Ctrl+C (⌘C), point at the table and press Ctrl+V (⌘V)
twice: "Unit 2" and "Unit 3" appear under the pointer. Turn on Terrain, add a house, copy it,
and open a new game: Edit › Paste puts the house in the new game and turns terrain mode on.
