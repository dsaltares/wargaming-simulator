# Proposal

## Why

The walking skeleton has one square stand that can only slide. A solo game needs many
stands, in the base shapes real games use (square and rectangular, round, oval), that can be
picked, moved and turned without passing through each other. Rotation also brings in the
deterministic sine and cosine that every later movement tool (wheels, pivots, arcs) relies on,
so peers in different browsers still compute identical states.

## What Changes

- **Base shapes:** rectangular (`width × depth`), round (`diameter`) and oval
  (`width × depth`) bases in the game state.
- **Deterministic trigonometry:** the sine and cosine of every facing (0–3599 tenths of a
  degree) come from a table of `Math.sin`/`Math.cos` rounded to 9 decimals in `core`. A test
  proves every value is far enough from a rounding midpoint that every browser builds the same
  table.
- **No overlap where a stand ends:** stands may pass over each other while moving or turning,
  but never end overlapping; touching is allowed. A move or turn whose end is taken ends at the
  free point (or facing) closest to it, short of the stand there. Moves and turns keep the
  whole base on the table at its current facing.
- **New commands:** `stand.add`, `stand.rotate`, `stands.move` (several stands as one rigid
  group) and `stands.remove`. `stand.move` now also ends short of a stand at its target.
- **Selection** (view state, not game state): click selects one stand, Shift+click adds or
  removes, clicking empty table or Escape clears. Selected stands are highlighted.
- **Moving the selection:** dragging a selected stand moves every selected stand together,
  passing over other stands. While the pointer is over another stand, the dragged stand is
  drawn just short of it.
- **Turning:** with exactly one stand selected, a handle in front of it turns it to face the
  pointer (Shift snaps to 15°). Q and E turn it by 15° (Shift: 1°).
- **Toolbar:** an "Add stand" menu with preset sizes (including the Triumph! 40 mm bases) and
  a "Custom…" dialog, and a "Delete" button (also the Delete and Backspace keys).
- Round and oval bases are drawn as such, every base shows its front, and stands are drawn at
  their facing.
- **No WebGL 2:** the app shows only the error message, with no toolbar. Before this change it
  kept a working toolbar, which would now hold stand controls with nothing to act on.

**Out of scope:** units, formations and group turning (rotation needs exactly one selected
stand); box selection; pivoting about a corner or wheeling; measuring; undo and redo; save and
load; data packs (the size presets are built in); stand models other than the bare base;
editing a stand's base after adding it; checking overlap when decoding a state.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `game-state`: base shapes, distinct stand IDs, the trigonometry table, overlap, on-table
  limits at any facing, moves and turns that end short of an overlap, and the `stand.add`, `stand.rotate`,
  `stands.move` and `stands.remove` commands.
- `table-view`: the no-WebGL message alone, drawing every shape at its facing, selection, dragging the selection over
  other stands, and the rotate handle and keys.
- `app-shell`: the toolbar's "Add stand" menu, "Custom…" dialog and "Delete".

## Impact

- `packages/core`: new `model/` modules (`trig.ts`, `footprint.ts`, `overlap.ts`,
  `placement.ts`), `model/base.ts` and `model/clamp.ts` extended, and four command modules;
  `stand.move` changes. `model/trig.ts` is the one module excluded from the determinism lint's
  ban on `Math.sin` and `Math.cos` (`biome.json`).
- `packages/app`: selection and rotation logic and their input edges, shape rendering, the
  toolbar menu, dialog and delete button.
- New shadcn/ui components (`dialog`, `radio-group`, `input`, `sonner`); no other new
  runtime dependencies. No server, Docker or CI changes.
