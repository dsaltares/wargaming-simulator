# Proposal

## Why

Wargames move units, not loose models: an Old World regiment moves as one block of bases in
ranks and files, and an OPR or skirmish unit must keep its models close together. Today every
stand is on its own, so neither kind of game can be played. Units are the next step on the
roadmap toward a solo sandbox, and later tools (wheeling, reforming, list import, turns) all
work on units.

## What Changes

- **BREAKING** The game state gains a top-level `units` list. Every stand belongs to exactly
  one unit, which has an ID, a name the player sees, an ordered list of stands and a
  **formation**:
  - **Close order**: ranks and files, with the stands locked to slots in stand order and a
    left-aligned rear rank. Every stand has the same base.
  - **Skirmish**: stands placed freely, with a coherency rule. Each stand must be within a
    chain distance of another stand and within a spread distance of all the others (default
    1″ and 9″). A unit that breaks the rule is allowed but shown as out of coherency.
  - A unit of one stand still has a formation.
- New commands: `unit.add`, `units.move`, `unit.rotate`, `units.remove`, `unit.group`,
  `unit.ungroup`, `unit.rename` and `unit.formation`. `stand.add` is removed. `stand.move`,
  `stand.rotate` and `stands.move` refuse a stand of a close-order unit with more than one
  stand. `stands.remove` removes casualties, and a close-order unit refills the gaps from its
  rear rank.
- A new game's one stand is a one-stand skirmish unit named "Unit 1".
- Clicking selects a whole unit. Dragging moves the selected units as one group, and the
  rotate handle and Q/E turn a unit about its centre. Alt+click and Alt+drag work on a single
  stand of a skirmish unit. Delete removes the selected units, or the Alt-selected stands.
- **BREAKING** (UI) The "Add stand" menu is replaced by an "Add unit" dialog: a name, a base
  (the same presets or a custom size), the number of stands and a formation.
- A "Group" dialog makes the selected stands into a new unit. An "Edit unit" menu holds
  Rename…, Formation… (close order with files, or skirmish with coherency) and Ungroup.
- Hovering a stand shows its unit's name. An out-of-coherency skirmish unit has warning
  outlines, and its label says so.

## Out of scope

- Rearranging stands inside a close-order unit (drag onto a slot to swap) and mixed bases in
  close order (multi-slot big bases, smaller bases centred in a slot). These come next, in the
  follow-up change `regiment-composition`.
- Regiment moves: advance, pivot, wheel, reform with distances. Changing files re-lays the
  block out but measures nothing.
- Triumph!-style multi-model elements, data packs, unit types and profiles.
- Undo, save and load, sides and ownership.

## Capabilities

### New Capabilities
- `unit-tools`: the player-facing unit tools: the Add unit dialog, grouping, the Edit unit menu,
  the hover name label and the coherency warning.

### Modified Capabilities
- `game-state`: the `units` list and formations, the new and changed commands, the
  close-order layout, coherency, and a new game's unit.
- `table-view`: selecting, dragging, turning and highlighting work on units, with Alt for a
  single stand. The missing-WebGL message names the new toolbar.
- `app-shell`: the toolbar's contents, and Delete working on units and stands. The
  "Add stand" requirements move to `units`.

## Impact

- `packages/core`: the model (`game-state.ts`, a new `unit.ts`), close-order layout and
  coherency geometry, the new command modules, `apply-command.ts` and `new-game.ts`.
- `packages/app`: the selection store and selection logic (units or stands), the drag, rotate
  and stand-keys edges, the toolbar, the new dialogs and menu, the hover label, the warning
  outline and the test bridge's `getSelection`.
- Existing tests that use `stand.add`, or that expect `stand.move` from a plain drag, change
  with their scenarios.
