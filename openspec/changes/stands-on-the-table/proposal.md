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
  degree) come from a fixed table of correctly rounded values in `core`, identical in every
  browser.
- **No overlap:** two bases never overlap; touching is allowed. Moves stop where the stand
  first touches another one, and turns stop at the last facing before contact. Moves and turns
  keep the whole base on the table at its current facing.
- **New commands:** `stand.add`, `stand.rotate`, `stands.move` (several stands as one rigid
  group) and `stands.remove`. `stand.move` now also stops at contact.
- **Selection** (view state, not game state): click selects one stand, Shift+click adds or
  removes, clicking empty table or Escape clears. Selected stands are highlighted.
- **Moving the selection:** dragging a selected stand moves every selected stand together.
  While the pointer is over another stand, the dragged stand rests against it; once the
  pointer is over free table, the stand jumps there, as if lifted over the obstacle.
- **Turning:** with exactly one stand selected, a handle in front of it turns it to face the
  pointer (Shift snaps to 15°). Q and E turn it by 15° (Shift: 1°).
- **Toolbar:** an "Add stand" menu with preset sizes (including the Triumph! 40 mm bases) and
  a "Custom…" dialog, and a "Delete" button (also the Delete and Backspace keys).
- Round and oval bases are drawn as such, every base shows its front, and stands are drawn at
  their facing.

**Out of scope:** units, formations and group turning (rotation needs exactly one selected
stand); box selection; pivoting about a corner or wheeling; measuring; undo and redo; save and
load; data packs (the size presets are built in); stand models other than the bare base;
editing a stand's base after adding it; checking overlap when decoding a state.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `game-state`: base shapes, distinct stand IDs, the trigonometry table, overlap, on-table
  limits at any facing, contact-stopping moves, and the `stand.add`, `stand.rotate`,
  `stands.move` and `stands.remove` commands.
- `table-view`: drawing every shape at its facing, selection, dragging the selection with
  contact, and the rotate handle and keys.
- `app-shell`: the toolbar's "Add stand" menu, "Custom…" dialog and "Delete".

All three capabilities come from `table-walking-skeleton`, which must be archived before this
change, so that the requirements it modifies exist in `openspec/specs/`.

## Impact

- `packages/core`: a new `geometry/` module (trigonometry table, footprints, overlap,
  placement) and four command modules; `stand.move` changes. A generator script for the
  trigonometry table sits outside `core/src`.
- `packages/app`: selection and rotation logic and their input edges, shape rendering, the
  toolbar menu, dialog and delete button.
- No new runtime dependencies. No server, Docker or CI changes.
