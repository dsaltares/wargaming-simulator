# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Units**, **Store**, **Game
files**, the app's **Edges**, **Stores**, **Units on screen**, **Terrain on screen** (ground
pose) and **Shell** (the Dice panel). What this change touches:

- `StandSchema` and `UnitSchema` are `z.strictObject`s. Their exact encodings appear in many
  scenarios (`state.model#example`, `state.unit-commands#json`, `file.format#example`,
  `autosave.storage#format`).
- Drag and turn previews don't go through stores. `drag-input-edge.ts` (`createGroupDrawer`)
  and `rotate-controller.ts` (`drawStands`) place each object named `<prefix><stand ID>` in
  `DRAWN_PARTS` (`stand-mesh.tsx`) at the previewed pose every frame.
- `dice-panel.tsx` is the precedent for a right-hand `<aside>` toggled from the toolbar, with
  its open state in a store kept for the page's life.
- `unit-label.tsx` builds the hover text in `logic/unit-label.ts`.

## Goals / Non-Goals

**Goals:**
- Tokens and wounds are game state, changed only by commands, so undo, redo, save, load,
  autosave and (later) online play need nothing new.
- Nothing about existing games changes: no file format version bump, and every existing exact
  JSON stays byte-identical (`token.optional`).
- A token kind is data: a core ID plus an app catalogue entry. A pack can add kinds later
  without new code paths.

**Non-Goals:**
- Loading token art at runtime (packs), and theming token art.
- Loose tokens on the table. If they come, they are a new top-level list like `terrain`, not
  a change to this design.

## Decisions

### 1. Optional fields on the unit and the stand (`token.unit-tokens`, `token.wounds`, `token.optional`)

- `core/src/model/tokens.ts`: `TOKEN_KINDS` (a `const` tuple in catalogue order),
  `TokenKindSchema = z.enum(TOKEN_KINDS)`, `UnitTokenSchema = z.strictObject({ kind, count:
  z.int().min(1).max(99) })` and `UnitTokensSchema`, a `.min(1)` array whose `superRefine`
  reports a repeated or out-of-order kind at its index. Helpers `tokenCount(unit, kind)`,
  `withToken(unit, kind, count)` (keeps catalogue order, drops the field when empty),
  `withWounds(stand, wounds)` (drops the field at 0) and `sumTokens(units)` (capped at 99).
- `UnitSchema` gains `tokens: UnitTokensSchema.optional()` after `standIds`. `StandSchema` gains
  `wounds: z.int().min(1).max(99).optional()` after `facing`. Zod key order keeps encoding
  canonical (`state.canonical`).
- The field is **absent, never `undefined`**: the helpers delete the key. `encodeJson` would drop
  an `undefined` anyway, but `toEqual` in tests and object spreads would not, so states built
  in memory must match decoded ones.
- *Alternatives:*
  - Top-level `tokens` and `wounds` lists keyed by unit or stand ID, like `rolls`. Rejected:
    every removal, refill, group and ungroup would have to prune or remap them, the decoder
    would need orphan checks, and `state.model#example` and `file.format#example` would change
    text.
  - A record `{ pinned: 2 }` on the unit. Rejected: object key order would depend on the order
    tokens were added, which breaks canonical encoding unless every write sorts it. An empty
    record would also need a rule of its own.
  - Storing 0 counts (a fixed array of 12 counts). Rejected: it changes every unit's encoding.

### 2. Commands (`token.commands`, `token.set-token`, `token.set-wounds`, `token.clear`)

- One module per command in `core/src/commands/`: `unit-set-token.ts`, `stand-set-wounds.ts`
  and `tokens-clear.ts`, dispatched from `apply-command.ts` with the exhaustive switch.
- Setting the current value, and clearing a kind no unit has, succeed with an equal state, as
  `table.set-mat` does. The app doesn't send them (buttons are disabled), so no empty history
  steps appear in practice. A `no-change` error was rejected because it would differ from
  `table.set-mat`.
- `stand.set-wounds` works on any stand, including one held in close order. The `stand.*`
  close-order refusal (`state.move-stand#close-order`) is about moving stands, not marking
  them.

### 3. Every other command keeps the fields (`token.follow`, `token.group`, `token.ungroup`)

- Every command already copies stands and units with spreads (`{ ...stand, position }`), so the
  new fields ride along. Each `apply` must be audited for a place that rebuilds a stand or unit
  from named fields: `formation.ts` (`relayFromSlot0`, `refill`), `placement.ts`,
  `unit-formation.ts`, `unit-swap.ts`, `unit-ungroup.ts`. `token.follow#refill` covers the
  riskiest path (refill and move).
- `unit.group`: the args schema is `UnitSchema.omit({ tokens: true })`, strict, so a stray
  `tokens` fails at `args.unit.tokens`. Before the stands leave their units, `apply` collects
  the units whose every stand is listed and sets the new unit's tokens to `sumTokens` of them.
- `unit.ungroup`: every new unit is `{ ...old, id, name, formation, standIds }` with the old
  `tokens` kept.
- `unit.add` keeps `UnitSchema` and `StandSchema` as they are, so a unit added with tokens or
  wounds keeps them. Nothing in the app does that today. A list importer might later.

### 4. The token catalogue and symbols are app data (`token.kinds`)

- `app/src/logic/token-catalog.ts`: `TOKEN_CATALOG: Record<TokenKind, { name, colour, glyph }>`,
  where `glyph` is SVG path data in a 24 × 24 view box, drawn for this repo (no licence to
  track). It follows `mats.ts` and `terrain-catalog.ts`: names live in the app, and a missing
  kind is a type error. A unit test checks that names, colours and glyphs are distinct.
- The panel draws `<svg viewBox="0 0 24 24"><path d={glyph}/></svg>` in the kind's colour.
- A disc's top is a 128 × 128 canvas texture: a filled circle in the kind's colour, the glyph
  in white through `new Path2D(glyph)`, and the count in a corner badge when above 1. Textures
  are cached per `(kind, count)`. A `Path2D` is synchronous, so there are no loading states to
  handle.
- *Alternative:* SVG files in `public/tokens/` loaded as images. Rejected for now: it adds a
  loader with loading and failed states (like `model-cache.ts`) for no gain while the art is
  built in. Pack tokens will need it, and the catalogue entry can grow a `url` then.

### 5. Where the discs go (`token.discs`, `token.discs-draw`)

- `app/src/logic/token-row.ts`: `tokenRow(unit, stands)` → `{ kind, count, x, y, facing }[]`,
  pure. C and the facing come from core `unitCentre` and `unitFacing`, b from
  `support(footprint, 0)` in −F for each stand. Unit tests prove `token.discs#row`, `#turned`
  and `#regiment`. Positions aren't rounded: this is drawing only.
- `renderer/token-layer.tsx`: one group per unit with tokens, subscribing to that unit and its
  stands, with one `token:<unit ID>:<kind>` mesh per disc (a 64-segment cylinder; the top
  carries the canvas texture). Each disc is placed with `groundPose` like a stand. Discs have
  `raycast` disabled, like the highlight, so the picker never sees them
  (`token.discs-draw#not-picked`). `userData.shown` holds the drawn count text, for tests.
- Previews: a new `renderer/token-preview.ts` exports `drawTokenRows(scene, game, previewed)`.
  It takes the previewed stands, recomputes `tokenRow` for each unit they belong to, and places
  its discs. `createGroupDrawer` and `drawStands` call it after placing the stands. When the
  preview ends, the layer's own subscription puts the discs back from the game state.

### 6. Wound pips (`token.pips`)

- `stand-mesh.tsx` draws `stand-wounds:<id>` as a sibling of the stand group, as the outlines
  are: a 12 mm red disc 0.5 mm thick, on the base's top at its centre, turned with the stand,
  with a canvas texture of the number in white, cached per number. `{ prefix: "stand-wounds:",
  lift: <base height> }` joins `DRAWN_PARTS`, so drag and turn previews move it with no other
  change. It is never picked.

### 7. The Tokens panel (`token.panel` … `token.panel-focus`)

- `renderer/tokens-store.ts`: `{ open, focus }`, where `focus` is the stand ID whose wound row is
  hovered. It is kept for the page's life, like `dice-store.ts`, and never saved. `focus` is
  cleared when the panel closes.
- `logic/token-panel.ts`: `panelUnit(selection, game)` (`token.panel-unit`) and the row models
  (counts, enabled states, the next count for each button). Unit-tested.
- `shell/tokens-panel.tsx`: an `<aside aria-label="Tokens">`, 320 px, scrolling on its own. The
  page's flex row is the view, then Tokens, then Dice, so the Tokens panel sits left of Dice
  when both are open. It reads the game and selection stores and dispatches through the app
  store.
- `stand-mesh.tsx` adds a `stand-focus:<id>` outline (a new `OutlineStyle`, in a colour of its
  own, `FOCUS_COLOUR` in `colours.ts`) while `focus` names the stand.
- A popover anchored to the toolbar was rejected: it would cover the table while editing, and
  it closes on every click on the table.

### 8. The label (`token.label`)

- `logic/unit-label.ts` gains the token and wound parts. The hover store already gives the
  hovered stand, so its wounds are at hand.

### 9. Test bridge

- `window.__wargaming` gains `getTokenDiscs()`: for each disc, `{ unitId, kind, x, y, shown }`
  in table mm, read from the scene. Browser tests for `token.discs-draw` and `token.pips` use
  it and the named objects.

## Risks / Trade-offs

- [A command rebuilds a stand or unit and silently drops `wounds` or `tokens`] → the audit list
  in §3, `token.follow#refill`, and a core property-style test applying every existing command
  scenario to a state whose stands and units all carry tokens and wounds, checking that the
  survivors keep them.
- [Long token rows look odd behind a small unit: 12 kinds make a 355 mm row] → that's rare in
  play. The label lists the same tokens in text, and a later change can wrap rows.
- [Discs overlap neighbouring units or hang off the table] → accepted. They are never picked
  and draw over the ground only.
- [`state.model` is also modified by PR #173 (`tenth-mm-positions`)] → whichever change is
  archived second rebuilds its `state.model` block on top of the first. The two edits touch
  different words.

## Migration Plan

None. Old saves, autosaves and files decode unchanged (`token.optional`). Files with tokens or
wounds don't load in older builds, which is fine: there is one deployment.

## How to try it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Click the default unit, open "Tokens" and click "Add Pinned" twice and "Add Activated" once.
Two discs appear behind the stand, Pinned showing 2. Add a wound to Stand 1 and a red pip
showing 1 appears on the stand. Hover the stand: the label reads "Unit 1 · Activated · Pinned
2 · Wounds 1". Drag and turn the unit: the discs follow. Add a second unit, give it Activated,
and click "Clear Activated from all units". Undo brings both back.
