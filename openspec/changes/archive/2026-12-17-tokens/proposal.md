# Proposal

## Why

Every game we target marks state on the table with counters: a unit has activated, is pinned,
is shaken or fleeing, and a character or monster carries wounds. Today a player has to keep
that in their head or on paper. The solo sandbox needs it on the table, saved with the game
and undoable like everything else.

## What Changes

- **Twelve generic status tokens.** Activated, Pinned, Suppressed, Shaken, Disordered,
  Fleeing, Charged, Engaged, Overwatch, Hidden, Fatigue and Objective. Each has its own simple
  SVG symbol and colour, drawn for this repo. A token kind is data, so packs can add their own
  later.
- **Tokens belong to units.** A unit carries a count from 1 to 99 of each kind, such as three
  Pin markers. On the table they are 25 mm discs in a row just behind the unit, turned with
  it, sitting on the ground and following the unit as it moves or turns. A disc shows its
  count when that is above 1. Discs are never picked and may hang past the table's edge.
- **Wounds belong to stands.** Each stand carries a count of wounds taken from 0 to 99, shown
  as a small red numbered pip on the stand. Wounds stay with their stand when it moves,
  refills a gap or swaps places.
- **A "Tokens" panel.** A "Tokens" toolbar toggle opens a panel on the right, beside the Dice
  panel when both are open. With one unit selected, it shows a − / + row for each token kind
  and a "Wounds" row for each of the unit's stands. Hovering a stand's row outlines that
  stand. Each kind also has "Clear from all units", which removes it from every unit in one
  undoable step, for example at the end of a turn.
- **Grouping and ungrouping.** Grouping adds up the tokens of the units that are fully
  absorbed, capped at 99. Ungrouping gives every new unit a copy of the old unit's tokens.
- **The hover label lists tokens.** It reads, for example, "Spearmen · Activated · Pinned 2 ·
  Wounds 1".
- **Three commands.** `unit.set-token`, `stand.set-wounds` and `tokens.clear` are ordinary
  history steps: undone, redone, saved, loaded and autosaved like any other.
- Both new fields are left out when empty, so saves, autosaves and existing JSON from before
  this change load and encode unchanged.

## Out of scope

- Tokens loose on the table (objectives, blast or deployment markers) and tokens on single
  stands.
- Tokens from game packs, game-specific token sets and art, and editing token art in the app.
- Unit profiles: a stand's wound limit, automatic removal of a stand at its limit, and wounds
  carried over at unit level.
- Dragging tokens from a tray, a right-click menu, and keyboard shortcuts for tokens.
- Showing or hiding tokens per player. There are no players or sides yet.

## Capabilities

### New Capabilities

- `tokens`: the token kinds, the unit tokens and stand wounds in the game state, the three
  commands, grouping and ungrouping, the Tokens panel, the discs and pips on the table, and
  the label text.

### Modified Capabilities

- `game-state`: `state.model` lets a stand have `wounds`, `state.unit-shape` lets a unit have
  `tokens`, and `state.command-model` adds the three commands.
- `unit-tools`: `unit.label` adds the tokens and wounds to the label.
- `app-shell`: `shell.toolbar` gains "Tokens" after "Dice".

## Impact

- `packages/core`: `model/tokens.ts` (the kinds, and the unit-token and wounds schemas);
  `StandSchema` and `UnitSchema` gain optional fields; the commands `unit-set-token`,
  `stand-set-wounds` and `tokens-clear`; `unit.group` and `unit.ungroup` carry tokens.
- `packages/app`: the token catalogue (names, colours, SVG glyphs), the token row layout, the
  Tokens panel and its store, the disc and pip meshes, the hover label, the toolbar and the
  test bridge.
- Tests that check the toolbar order (`shell.toolbar#measure-controls`).
- `docs/roadmap.md`: the Tokens item gets the change ID. Loose tokens and objective markers
  stay on the roadmap.
- PR #173 (`tenth-mm-positions`) also modifies `state.model`. Whichever is archived second
  must rebuild its `state.model` block on top of the first.
