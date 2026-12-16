# Design

## Context

Builds on `docs/architecture.md`, mainly **Store**, **Patterns every change follows** and the
app's **Edges** and **Shell**. What this change touches:

- `core/src/game-store.ts` is "the single funnel where the command log, undo and networking will
  attach". Today it holds only the current state. `dispatch` replaces it and notifies
  subscribers.
- `app/src/shell/app-store.ts` wraps it with `onApplied`, which the test bridge counts, and the
  test-only `replace`, which swaps in a new core store.
- `app/src/main.tsx` renders `<App />` with no props, so `App` makes a new game. Browser tests
  mount `App` with their own stores.
- `renderer/stand-keys-edge.ts` shows the key-handling pattern: `keyBelongsElsewhere`, a `busy()`
  from the drag edge, and an `enabled()` that reads the measure store.
- `followGame` (`selection-store.ts`) already prunes the selection on every store change, and
  the measure store prunes on every change.

## Goals / Non-Goals

**Goals:**
- Undo and redo are instant and exact. An undone state is the same object that was shown
  before, not a recomputation.
- The history is plain data with a Zod schema (`file.format`). The file, the autosave and later
  online play and replays all share it.
- Loading never trusts a file. It decodes, then replays every command through `applyCommand`.
- No test or dev session touches the player's autosave unless it asks to.

**Non-Goals:**
- Persisting view state (camera, selection, measurements) in the file or the autosave.
- Compressing files or the autosave.

## Decisions

### 1. The history is data in `core/src/history.ts` (`history.record`, `history.undo`, `history.redo`, `history.branch`)

- `History = { initial: GameState; commands: Command[]; step: number; saved: number | null }`.
  `saved` is the saved step (`file.unsaved`).
- Pure functions return new histories: `record(history, command)` truncates `commands` to
  `step`, appends the command and sets `saved` to `null` when it was above the old `step`.
  `undo`, `redo` and `markSaved` are the others. `isUnsaved(history)` is
  `saved !== step`.
- The store keeps a parallel array `states`, where `states[i]` is the state after `i` commands.
  `states[0]` is `initial`. Undo and redo just index into it. States share unchanged parts
  (`state.commands#immutable`), so each step costs roughly the arrays a command copies. For
  example, 300 stands and 5,000 steps take about 12 MB of pointers.
- *Alternatives:* inverse commands, where every command computes its undo (rejected: removal
  with refill, swaps and placement steps aren't cheaply invertible, and a wrong inverse silently
  corrupts the game); replaying from `initial` on each undo (rejected: O(n) GJK work per press);
  checkpoints every N steps plus replay (kept as the fallback if memory is ever measured to
  matter, with the same API).

### 2. The core store gains undo, redo and loading (`history.*`)

- `GameStore` adds `undo(): boolean`, `redo(): boolean` (false and no notification when there is
  nothing to do), `getHistory(): History`, `markSaved()` and `load(replayed: Replayed)`.
  `createGameStore(initial)` keeps its signature and starts a history at step 0 with `saved` 0.
- `dispatch` records only successful commands (`history.record#failed`,
  `history.branch#failed-keeps`).
- Subscribers are notified on dispatch, undo, redo, load and `markSaved`. The app store's
  `onApplied` still fires only for dispatched commands, so `commandCount` keeps its meaning.
  `replace` (test bridge `setGame`) becomes a `load` of a fresh history.
- *Alternative:* history in the app store only (rejected: online play and replays need it
  in core, and the architecture already reserves the core store for it).

### 3. Game files and replay in `core/src/game-file.ts` (`file.format`, `file.load-errors`, `autosave.storage`)

- `GameFileSchema`: `z.strictObject({ format: z.literal("wargaming-game"), version:
  z.literal(1), initial: GameStateSchema, commands: z.array(CommandSchema), step: z.int().min(0)
  })`, with a refinement that `step` is at most `commands.length` (path `step`).
  `AutosaveSchema`: `z.strictObject({ file: GameFileSchema, saved: z.int().min(0).nullable()
  })`, where `saved` is also at most the command count.
- `readGameFile(text)` decodes in two passes. A loose `{ format, version }` probe tells
  `unsupported-version` apart from `not-a-game`. Then it decodes fully and replays, returning
  `{ ok: true, replayed: { history, states } }` or `{ ok: false, error: { code: "not-a-game" |
  "unsupported-version" | "damaged", step? } }`. `readAutosave` does the same for the wrapper.
- Encoding goes through `encodeJson`, so the file text is canonical (`file.format#example`).
- The core stays free of `Date`. The file name comes from the app (§6).

### 4. One keys edge for the game shortcuts (`history.keys`, `file.save`, `file.load`)

- `logic/game-keys.ts`: `gameShortcut({ key, ctrl, meta, shift }, mac)` returns `"undo" |
  "redo" | "save" | "load" | null`. The modifier is `meta` on macOS and `ctrl` elsewhere, and it
  matches `key.toLowerCase()` (the character typed, not `event.code`, so Ctrl+Z follows the
  layout's Z). Ctrl+Y is redo only off macOS.
- `logic/platform.ts`: `isMac(platform)` reads `navigator.userAgentData?.platform ??
  navigator.platform`, passed in by the edge so it can be tested. Browser tests inject the
  platform.
- `renderer/game-keys-edge.ts` (`attachGameKeys`) is attached in `table-view.tsx` next to the
  stand keys, with `busy` from the drag edge, `measureOn()` from the measure store, and `onSave`
  and `onLoad` callbacks that `TableView` takes as props from the shell. It returns early on
  `keyBelongsElsewhere` or `busy()`. Undo and redo also return early with measure mode on. Save
  and load still work in measure mode, matching the always-enabled menu. On a match it calls
  `preventDefault`, so Ctrl+S, Ctrl+O and Ctrl+Y never reach the browser.

### 5. Game menu, Undo/Redo buttons and the discard dialog (`file.menu`, `history.controls`, `file.unsaved`, `shell.toolbar`)

- `shell/game-menu.tsx`: a shadcn `DropdownMenu` named "Game" first in the toolbar, with "New
  game", "Save game" and "Load game…".
- "Undo" and "Redo" are text `Button`s (`variant="ghost" size="sm"`, like "Reset view"), just
  left of "Reset view". A `useHistory(store)` hook (`renderer/game-store-hooks.ts`) gives `canUndo` and `canRedo`.
- `shell/discard-dialog.tsx`: a shadcn `Dialog` titled "Discard unsaved changes?", with
  "Discard" and "Cancel". `shell/game-actions.ts` holds `newGame`, `saveGame` and `loadGame`.
  Each takes the stores and the injected I/O (§6), so the menu, the shortcuts and tests share
  them. `requestReplace(action)` opens the dialog when `isUnsaved`, and otherwise runs the
  action.
- Replacing the game (`file.load`, `file.new-game`) calls `store.load`, then resets the camera
  as "Reset view" does, clears the selection, and sends a new measure action `{ type: "off" }`.
- Messages use the existing `sonner` `toast`, as `unit.no-room` does.

### 6. Browser file I/O behind injected functions (`file.save`, `file.load`)

- `shell/file-io.ts`: `downloadText(text, name)` uses a `Blob` (`application/json`),
  `URL.createObjectURL` and a temporary `<a download>`, then revokes the URL.
  `pickTextFile()` resolves `{ name, text } | null`. It uses a temporary `<input type="file"
  accept=".json,application/json">`, and its `cancel` event (Chrome 113+, Firefox 91+, Safari
  16.4+) resolves `null`.
- `logic/game-file-name.ts`: `gameFileName(date)` gives `wargame-YYYY-MM-DD-HHmm.json` from
  local fields.
- `App` takes optional `files: { download, pick, now }`, defaulting to the real ones. Browser
  tests pass fakes, because a native file picker can't be driven from vitest browser mode.
  The e2e test uses Playwright's real download and file chooser events.
- After "Discard", the picker opens from the dialog's click handler, which is a user activation,
  so browsers allow it.
- *Alternative:* the File System Access API (`showSaveFilePicker`), which saves in place without
  a download. Rejected: it isn't in Firefox or Safari (`shell.browsers`).

### 7. Autosave is opt-in and wired in `main.tsx` (`autosave.*`)

- `shell/autosave.ts`: `restoreAutosave(storage)` returns `{ replayed, message? }`. With no key
  it returns a new game. With an unreadable value it returns a new game and the
  `autosave.restore` message. `attachAutosave(store, storage, warn)` subscribes and, on every
  notification, writes `encodeJson(AutosaveSchema, …)` synchronously. A throwing `setItem`
  calls `warn` once per attach.
- `main.tsx` restores, creates the app store from the result and passes `store` and
  `autosave: window.localStorage` to `App`. `App` attaches autosave only when that prop is
  given, and shows the restore message on mount. Browser tests omit it, so they never read or
  write `wargaming.game`. Playwright contexts start with empty storage, so existing e2e tests
  still see a new game.
- *Alternatives:* IndexedDB (rejected for now: async, so "written before the next change" needs
  a queue; it becomes worth it if games outgrow the about 5 MB `localStorage` quota);
  debouncing writes (rejected: a reload just after a change would lose it).

### 8. Test bridge

`TestBridge` gains `getHistory(): { commands: Command[]; step: number; saved: number | null }`.
`setGame` now starts a fresh history at step 0, so it is never unsaved.

### 9. Where scenarios are proved

| Scenarios | Layer |
|---|---|
| `history.record`, `.undo`, `.redo`, `.branch`; `file.format`; `file.load-errors` (reading); `file.unsaved#undo-back`, `#branch` (`isUnsaved`); `autosave.storage` | core unit |
| `gameShortcut` and `gameFileName` behind `history.keys`, `file.save#name` | app logic unit |
| `history.controls`, `history.keys`, `history.view`, `file.menu`, `file.save`, `file.load`, `file.load-errors` (messages), `file.new-game`, `file.unsaved`, `autosave.write`, `autosave.restore#missing`, `#invalid`, `shell.toolbar` | browser (fake files, fake storage) |
| `autosave.restore#reload`, plus one real save and load round trip | e2e (production build) |

## Risks / Trade-offs

- [`localStorage` is about 5 MB per origin. A very long game could outgrow it] → the
  storage-full message tells the player, and saving to a file still works. IndexedDB is the
  next step (§7).
- [Encoding the whole history on every change gets slower as games grow] → about 150 bytes per
  command, so 5,000 commands is under 1 MB and a few milliseconds. Measure before optimising.
- [Replaying a long file runs GJK placement thousands of times] → a core test loads a
  5,000-command file and checks it replays in under 2 s on CI.
- [Browsers may not let a page take over Cmd+O or Cmd+S] → current Chrome, Edge, Firefox and
  Safari let a page prevent both. If one doesn't, the menu still works, and `shell.browsers`'
  engine smoke test covers keys in all three engines.
- [Each Q/E press is its own step, so undoing a slow turn takes many presses] → accepted for
  now (proposal, out of scope). Merging steps can come later without changing the format.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Move a stand, press Ctrl+Z (Cmd+Z) and Ctrl+Shift+Z, choose Game › Save game, reload the page,
and choose Game › Load game… to load the downloaded file. `yarn start` serves the production
build at http://localhost:8080.

## What this adds to `docs/architecture.md`

- **Core:** `history.ts` and `game-file.ts`. The store owns the history and the states per step.
- **App:** `logic/game-keys.ts`, `logic/platform.ts`, `logic/game-file-name.ts`,
  `renderer/game-keys-edge.ts`, `shell/game-menu.tsx`, `shell/discard-dialog.tsx`,
  `shell/game-actions.ts`, `shell/file-io.ts` and `shell/autosave.ts`. Also the measure
  `off` action, the `files` and `autosave` props on `App`, and `getHistory` on the test bridge.
- **Storage:** `localStorage["wargaming.game"]`, next to `wargaming.theme` and
  `wargaming.units`.
