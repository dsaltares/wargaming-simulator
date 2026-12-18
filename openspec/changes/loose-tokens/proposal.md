# Proposal

## Why

Games put markers on the table that belong to no unit: numbered objectives to hold, and area
effects such as a blast, a fire or a cloud of smoke that hit whatever stands under them. The
`tokens` change left these out: tokens today only sit behind a unit. The solo sandbox needs
them on the table, saved with the game and undoable like everything else.

## What Changes

- **Eight loose token kinds.** Objective, Marker, Blast, Fire, Smoke, Spell, Poison and
  Rubble, each with its own SVG symbol and colour, drawn for this repo. Blast through Rubble
  are *area* kinds. A kind is data, so packs can add their own later.
- **Loose tokens are game state.** A new optional `looseTokens` list holds each token's ID,
  kind, position (whole mm, centre on the table) and an optional number from 1 to 99. Every
  token is a disc 40 mm across. The field is left out when there are none, so every saved
  game and every existing exact JSON is unchanged.
- **Four commands.** `loose.add`, `loose.move`, `loose.set-number` and `loose.remove`. They are
  ordinary history steps: undone, redone, saved, loaded and autosaved like any other.
- **On the table.** A token is a 40 mm disc lying on the ground under the stands, tilting on
  hills, showing its symbol, colour and number. It never blocks stands and is never blocked.
- **Played in normal play.** Click a token to select it, Shift+click to add or remove
  tokens, drag to move the selection, and press Delete to remove it. A selection is units,
  stands or loose tokens, never a mix. A stand on top of a token takes the click. Box select
  and Select all still select units only. Hovering a token shows its name, such as
  "Objective 2".
- **Areas show what they cover.** A stand whose base overlaps an area token gets an outline,
  live while either is dragged. Its hover label adds "Under Blast 2".
- **Added from the Tokens panel.** A new "On the table" section has an "Add <name>" button per
  kind, which places the token at the centre of the view and selects it. A new Objective gets
  the lowest free objective number. With one loose token selected, the section shows its
  number with buttons to lower and raise it.
- **Measuring reaches tokens.** The ruler and range ring anchor to a token's disc as they do
  to a stand's base, so "within 6" of objective 2" can be measured.

## Out of scope

- Tokens of other sizes, area templates of a chosen radius (3" or 5" blasts), rectangles and
  flame templates. Every loose token is 40 mm across.
- Turning tokens. Tokens have no facing.
- Labels other than a number, and tokens per player or side.
- Box select or Select all catching tokens, and selecting tokens together with units.
- Rules that act on coverage (removing casualties, scatter), and tokens from game packs.
- Deployment lines and zones (the roadmap's **Table setup** item).

## Capabilities

### New Capabilities

- `loose-tokens`: the loose token kinds, the `looseTokens` state and its commands, coverage,
  drawing, selecting, dragging, deleting, the hover label, the panel section and measuring to
  tokens.

### Modified Capabilities

- `game-state`: `state.model` allows the optional `looseTokens` field, and
  `state.command-model` adds the loose token commands.
- `table-view`: `select.click` lets the selection be loose tokens; `drag.cursor` shows `grab`
  over them; `drag.empty-table` and `select.box` don't start a box on a token; and
  `select.box-catch` replaces a token selection.
- `app-shell`: `delete.selected` removes selected loose tokens.
- `tokens`: `token.label` adds the area tokens covering the hovered stand.
- `camera`: `camera.edge-pan` also pans while a loose token is dragged.

## Impact

- `packages/core`: `model/loose-tokens.ts` (kinds, schema, coverage), `GameStateSchema` gains
  the optional field and the ID check, and new command modules `loose-add`, `loose-move`,
  `loose-set-number` and `loose-remove`. Commands that add entities check loose token IDs too.
- `packages/app`: the loose token catalogue, the selection model and its reducer, the drag
  edge, picking, the measure edge, the Tokens panel, the disc and outline meshes, the labels,
  Delete, and the test bridge.
- `docs/roadmap.md`: the **Loose tokens** item gets the change ID.
