# Design

## Context

Builds on `docs/architecture.md` (optional fields **absent, never `undefined`**, the codec, the `triumph/`
folders, Zustand view stores, panels over the view) and on `triumph-setup`, whose deployment state, card and
placing it uses. What shapes this change:

- Every stand in `stands` is on the table, and core's geometry, overlap and drawing rely on it.
- A Triumph! unit holds one stand, so taking a unit off the table loses only its name and tokens.
- The builder's format is its ADR 0046: version 1, codes to match on, names in the player's language. The
  builder has no file export and no CORS endpoint, only "Copy as text…".
- Its `key` is our faction ID. Checked on 2026-12-24 against the builder's reference data: all 656 keys and
  names match `army-lists.json`.

## Goals / Non-Goals

**Goals:**
- One place that knows of every stand of an army, for `triumph-casualties` to add losses to.
- Core knows nothing of the builder's format.

**Non-Goals:**
- Sharing code or a package with the army builder.

## Decisions

### 1. Off-table stands are their own list (`army.state`, `army.off-table`)

- `core/src/triumph/army.ts`: `ArmiesSchema`, the card codes, and pure helpers (`armyOf`, `withArmy`, which
  drops an empty army and an empty list, `reserveOf`, `garrisonOf`). `GameStateSchema` gets `armies` between
  `battle` and `game`, and its `superRefine` checks seats, IDs and garrisons across the state. `idsInUse`
  includes off-table IDs, so `unit.add` and `table.paste` refuse them with `duplicate-id`.
- A stand keeps its ID on and off the table, so the history can be followed.
- *Alternatives:* a flag on `stands` (rejected: every geometry function would have to skip them); keeping the
  imported list and comparing it with the table (rejected: hand-added, deleted and dismounted stands make
  the difference wrong); view state (rejected: lost on reload and not undoable).

### 2. The stand carries what its list says (`troop.listed`)

- Worth, ally, battle line and the entry's description live in `troop`, so they follow the stand through
  every command without new code, and copying works.
- Worth is stored in half points because stored numbers are whole and a Sword-Fighting stand is worth 3½.
- *Alternative:* an index into the imported list (rejected: it dangles once a stand changes player or game).

### 3. Commands (`army.commands` to `army.players`)

- One file per command in `core/src/triumph/`. `army.place` reuses `unit.add`'s checks and takes whole units,
  as `table.paste` does, so "Place as…" needs no command of its own.
- The garrison rule (`army.garrison-follow`) is one function over the state, run after `units.remove`,
  `stands.remove`, `units.set-player`, `army.take-off` and `army.import`.
- `generals.ts` also looks at off-table stands (`army.general`).

### 4. Reading a list (`army.read*`)

- `app/src/logic/triumph/builder-list.ts`: text → `decodeJson` with Zod objects that **strip** unknown fields,
  the one exception to `z.strictObject`, because the format says new fields don't raise its version. It returns
  the import or one of the errors as a tag; the dialog has the texts.
- `builder-codes.ts` holds the 26 troop codes. Costs go in the core's `army.ts`, next to `halfPoints`.
- The sample list is copied to the app's test fixtures with its source and commit. It is invented data: no real
  army's troop options enter this public repository.
- *Alternatives:* a file picker (rejected: the builder has no file); reading the clipboard with a button
  (rejected: Firefox and Safari ask for permission, and Ctrl+V works everywhere); an HTTP fetch by share link
  (rejected: needs CORS and an endpoint in the builder).

### 5. Import dialog (`army.import-dialog`, `army.players-dialog`, `army.wizard`)

- `shell/triumph/import-list-dialog.tsx` returns a parsed list to its opener and applies nothing. The "Players"
  dialog keeps it with the row and the wizard's reducer with the player, until "Save" or the first "Roll", which
  is when each already saves the faction.
- *Alternative:* importing at once (rejected: "Cancel" would no longer cancel).

### 6. The "Armies" panel (`army.panel*`, `army.choose`, the buttons)

- `logic/triumph/army-panel.ts` gives the sections and rows from the state; a view store `armies-store.ts` holds
  `open`, the player to scroll to and the numbers chosen, cut to what the rows have.
  `shell/triumph/armies-panel.tsx` draws it.
- `attachPanelWidthRule` learns the third panel. "Look at dice" counts it as it does the Tokens panel.
- It opens from the "Game" menu and the "Deployment" card: the toolbar has no room left at 480 px.

### 7. Placing (`army.place-button`, `army.place-where`)

- `troopRow` takes a list of troops instead of one type and a number, and lines up the fronts. With one type it
  gives what it gives today. `deployment-place.ts` from `triumph-setup` places it.

### 8. Tokens (`token.kinds`, `pack.tokens`)

- Four kinds join the core's list, at its end, so the order of saved tokens doesn't change. The pack schema gets
  `tokens` and `wounds`; the panel reads those and what the game already has.

### 9. Order of work

`triumph-setup` is built and archived: this change modifies `state.model`, `state.command-model` and `battle.add` as
that one leaves them. Then the core state and `troop.listed`, the reader, and the tokens are independent. The
commands need the state, the dialog needs the reader and `army.import`, and the panel needs the commands.

## Risks / Trade-offs

- **A token behind a stand can be hidden by the rank behind it.** → The hover label lists tokens too.
- **A card bought for only some of an entry's stands can't be matched to them.** The builder names entries by
  description. → The dialog says that its points aren't counted. If that proves common, the builder can export
  the entry's ID.
- **"Place as…" can't be undone from the reserve:** the stand keeps the new type and the greater worth. → Undo.
- **The builder may change its format.** → The version is checked, and the message says what is wrong.
- **Between this change and `triumph-casualties`, a deleted stand is simply gone** after the deployment. → "Take
  off the table" keeps it, and undo brings it back.

## Sources

Triumph! rules 2 (victory), 11.2 (allies), 12.1 (costs), 27 and 28 (deployment, garrisons), 40 (flank march) and
72 (camps). The battle cards' texts on Meshwesh, for Supporting Bowmen, Deployment Dismounting, No Camp, Standard
Wagon, Pack Train and Herds, and the cards that change points.
[ADR 0046](https://github.com/dsaltares/triumph-army-builder/blob/main/docs/adr/0046-a-list-exports-as-versioned-json.md)
of the army builder.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

In Triumph! Army Builder open a list, choose "Copy as text…", then "JSON", and "Copy". In the simulator choose
Game › New game, pick "Triumph!", leave "Set up the battle" checked and click "Create". Click "Import list…" for
Player 1, paste and click "Import": the faction and its ratings fill in. Choose "Dry" for Player 2, go through the
wizard and click "Place terrain". On the "Deployment" card add the camps, then click "Place troops…", choose some
stands in the "Armies" panel and click "Place". Garrison the camp with one of the others, set one aside, press
Delete on a placed stand and see it back in reserve.
