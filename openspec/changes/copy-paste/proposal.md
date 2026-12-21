# Proposal

## Why

Setting out an army means making the same regiment, the same skirmish screen or the same
hedge line again and again through "Add unit" or "Add terrain", one dialog at a time. Players
expect the usual Cut, Copy and Paste: copy what is selected, paste copies of it where they
point, and carry pieces from one saved game into another.

## What Changes

- **Copy.** Puts the selected units, Alt-selected stands or loose tokens (or, in terrain mode,
  the selected terrain pieces) on a clipboard. Nothing in the game changes.
- **Cut.** Copies, then removes the selection with the existing remove command, as one undo
  step.
- **Paste.** Adds copies with new IDs, keeping their layout and facings, as one undo step,
  through a new `table.paste` command. The copies become the selection. Ctrl+V puts them under
  the pointer when it is over the table; otherwise they go at the centre of the view, as
  "Add unit" does. Units that land on stands, or off the table, move aside on the 5 mm grid;
  terrain and tokens are kept on the table. The clipboard stays, so it can be pasted again.
- **What a copy carries.** Units keep their formation, bases, tokens and wounds. Their names
  take the next free number ("Spearmen" → "Spearmen 2"). Alt-selected stands paste as one new
  skirmish unit with their source unit's coherency. Pasted objectives take the lowest free
  numbers.
- **Mode follows the paste.** Pasting terrain turns terrain mode on; pasting units or tokens
  turns it off.
- **Clipboard in this browser.** Kept in `localStorage`, so it survives a reload, "New game"
  and "Load game…", and other tabs see it. The browser asks no permission.
- **Menu and keys.** The "Edit" menu gets a first section, "Clipboard", with "Cut", "Copy" and
  "Paste" and their hints. Ctrl+X, Ctrl+C and Ctrl+V (⌘ on macOS) do the same. All three are
  off in measure mode. Ctrl+C and Ctrl+X are left to the browser while text on the page is
  selected.

## Out of scope

- Toolbar buttons for Cut, Copy and Paste: they would break the toolbar's 480 px minimum, so
  they live in the "Edit" menu (decided with the player).
- The system clipboard: copying to other apps, or pasting text or images from them.
- Copying deployment zones and lines (not selectable yet), dice rolls, or a unit's tokens
  alone.
- Duplicate (Ctrl+D), paste in place, or pasting at a chosen facing.
- A clipboard history or more than one clipboard.

## Capabilities

### New Capabilities

- `clipboard`: the `table.paste` command, the clipboard and its storage, Cut, Copy and
  Paste with what they carry, where pastes land, pasted names and objective numbers, the mode
  switch, the menu section and the keyboard shortcuts.

### Modified Capabilities

- `game-state`: `state.command-model` adds `table.paste` to the table commands.
- `app-shell`: `shell.toolbar-menus` and `shell.toolbar-names` add the "Clipboard" section to
  the "Edit" menu.
- `unit-tools`: `unit.casualty`'s X key does nothing while Ctrl or Cmd is held, so Ctrl+X only
  cuts.

## Impact

- `packages/core`: a `table-paste` command module that composes the checks of `unit.add`,
  `terrain.add` and `loose.add`, added to `CommandSchema` and `applyCommand`.
- `packages/app`: a pure clipboard module in `logic/` (the stored shape, copying from a
  selection, names, numbers and placement), a clipboard store over `localStorage`, the
  "Clipboard" section of `edit-menu.tsx`, three new game shortcuts in `game-keys.ts` and
  `game-keys-edge.ts`, and the shortcut hints.
- `docs/roadmap.md`: a **Copy and paste** item (`copy-paste`) under "Next".
