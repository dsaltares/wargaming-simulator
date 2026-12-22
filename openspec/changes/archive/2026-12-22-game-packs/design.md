# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, **Loose tokens** (the
absent-when-empty pattern), **Table setup in the app**, **Clipboard in the app** and the
**Shell**. What shapes this change:

- `Units` (`"in" | "cm"`) is read through `units-store.ts` by every label, form and snap, and
  is persisted. Every per-unit table is a `Record<Units, …>`, so a new unit is a type error
  wherever it isn't handled.
- `logic/table-setup.ts` already keeps sizes and maps as data in groups, one of them Triumph!'s.
- `newGame(stores, initial = createNewGame())` in `game-actions.ts` is the one way to start a
  game, and `replaceGame` the one way any game is swapped in.
- Units of one stand already work: drags, block moves, wheels and snapping act on units, and
  `snap.edges` gives a one-stand skirmish unit its base's sides.

## Goals / Non-Goals

**Goals:**
- One place says what a game offers. Components ask the pack; none tests for `"triumph"`.
- Generic games, their files and every exact JSON in the specs stay byte-identical.
- The pack fields are the ones the next four Triumph! changes extend.

**Non-Goals:**
- Fetching packs at runtime. The data is validated as if it could be, but it is bundled.
- Checks in core of what a pack allows. A game file with a regiment in a Triumph! game loads.

## Decisions

### 1. Core knows only the pack's ID (`pack.list`, `pack.state`, `pack.new-game`)

- `core/src/model/game-id.ts`: `GAME_IDS = ["generic", "triumph"] as const` and `gameOf(state)`,
  which returns `state.game ?? "generic"`. `GameStateSchema` gains
  `game: z.literal("triumph").optional()` as its last field. It is **absent, never
  `undefined`**, for Generic, as with `looseTokens`.
- Commands spread the state, so the field rides along. There is no command to change it.
- `createNewGame` stays as it is for Generic. `core/src/new-game.ts` gains
  `createEmptyGame({ game, table, deployment })` for packs that start empty.
- *Alternatives:* always writing `"game":"generic"` (rejected: every exact JSON in the specs
  and every saved file would change); keeping the pack beside the state in the game file
  (rejected: online play and the autosave would each need to carry it separately); a free-form
  string (rejected: a file naming an unknown game would load and then break the app).

### 2. A pack is data in the app, referring to catalogues by ID (`pack.data`)

- `app/src/logic/packs/pack.ts`: `PackSchema`, a `z.strictObject`:

  ```
  { id, name,
    units: "choice" | { name, mm },
    formations: boolean,
    newGame: { type: "sandbox" } | { type: "empty", size: <preset ID>, map: <map ID> },
    sizes: [<preset ID>, …], customSize: boolean, mapGroups: [<group ID>, …],
    dice: [<die kind>, …], terrain: [<terrain kind>, …],
    bases: [{ label, group?, base }, …], customBase: boolean }
  ```

  IDs are `z.enum`s built from the catalogues, so an unknown one fails at its path.
- `packs/generic.ts` and `packs/triumph.ts` hold one constant each, typed `z.input<typeof
  PackSchema>`. `packs/index.ts` has `PACKS`, a `Record<GameId, Pack>`, and `PACK_ORDER`. A test
  round-trips both through the codec.
- `BASE_PRESETS` moves from `shell/base-presets.ts` into the Generic pack.
- `renderer/pack-hooks.ts`: `usePack(store)` and `packOf(store)`, for components and edges.
- `formations: false` is what hides Group, Ungroup, Reform, casualties, the stand and formation
  fields, X, and Alt. They all follow from units being single stands, so one flag can't be
  half set.
- *Alternatives:* a list of hidden control names in the pack (rejected: it ties packs to the
  menu layout); JSON files (rejected for now: no type checking while writing them, and nothing
  loads them at runtime yet; the schema makes the move mechanical); packs in core (rejected:
  they refer to names, sizes and maps that live in the app; `triumph-troops` puts in core only
  what the state stores).

### 3. The units store follows the game (`pack.units`, `pack.follow`, `measure.format`)

- `Units` becomes `"in" | "cm" | "mu"`. `UnitsSchema`, for storage and the menu, stays
  `"in" | "cm"` and is renamed `UnitsChoice`. `MM_PER_UNIT.mu` is 20 and its suffix `" MU"`.
- `createUnitsStore` takes the game store. `getUnits()` returns `"mu"` when the pack fixes its
  units, else the player's choice, and it notifies when the game store changes that answer.
  Labels, forms, `wheel.snap` and the setup dialog need no other change.
- A test asserts that the Triumph! pack's `{ name: "MU", mm: 20 }` equals the table's entry.
- The range tables in `terrain-form.ts` and `table-setup-form.ts` gain an `mu` entry
  (`pack.terrain-ranges`, `pack.table-setup`). All of them lie inside the core's limits. The
  coherency tables take `UnitsChoice`: no coherency field is ever shown in MU.
- *Alternative:* a `units` value of `{ name, mm }` passed everywhere (rejected for now: ranges
  and messages are per unit and written by hand; the second fixed unit is the time to do it).

### 4. The "New game" dialog (`pack.new-dialog`, `pack.new-game`, `file.new-game`, `file.unsaved`)

- `shell/new-game-dialog.tsx`: a shadcn `Dialog` with a `Select`. `app.tsx` owns its open
  state. `requestReplace` is unchanged: its `action` for "New game" now opens the dialog.
- "Create" calls `newGame(stores, newGameFor(pack, newId))`. `logic/packs/new-game.ts` lays the
  pack's map out with `withIds` and calls `createEmptyGame`, or `createNewGame` for `sandbox`.
  When the new game has a deployment, it also sets `showDeployment` to `true`.
- With no autosave, the app still starts on a new Generic game, with no dialog.
- `triumph-setup` will add its steps to this dialog.

### 5. Hiding, not disabling (`pack.hidden`, `pack.alt`, `pack.add-unit`)

- Menus leave items out when `formations` is false or `units` is fixed. The stand-keys edge
  ignores X.
- Alt: `drag-input-edge.ts` and `box-controller.ts` pass `alt: event.altKey &&
  pack.formations` into their reducers. The reducers don't change.
- "Add unit" renders `AddStandForm` (Name, Base) when `formations` is false. It builds the same
  `UnitSpec` with `count` 1 and `DEFAULT_SKIRMISH_MM`, so placement and `unit.add` are shared.
  One stand is always in coherency, so no warning can show.
- *Alternative:* a third formation type, `single` (rejected: a one-stand skirmish unit already
  behaves this way, and a new type would touch every formation command).

### 6. Catalogues filtered by the pack (`pack.dice`, `pack.terrain`, `pack.table-setup`)

- The dice panel, the gallery and the setup dialog filter their lists by the pack's IDs. A
  gallery tab with no kinds isn't rendered.
- `replaceGame` compares the packs before and after. When they differ, it resets the dice
  controls, so a hidden Scatter die can't be rolled.
- `deploy.triumph-zones` is a new `MapDef`, `"triumph-zones"`, in the existing Triumph! group.
  It reuses `rect` and `gridLines(size, 3, 2)`.

### 7. The clipboard records its pack (`pack.clipboard`, `clip.storage`)

- `ClipboardSchema` gains `game: z.literal("triumph").optional()` before `paste`. `version`
  stays 1, because the Generic text is unchanged.
- `readClipboard` still returns the value. A selector, `usableClipboard(clipboard, game)`,
  gives `null` for another pack's, and "Paste" and Ctrl+V use it.
- *Alternative:* checking each copied unit and piece against the pack (rejected: more rules,
  and units copied from Generic will lack the troop type that `triumph-troops` adds).

## Risks / Trade-offs

- **An older build refuses a Triumph! file** as "isn't a saved game", since it doesn't know the
  field. Generic files still load in both directions. The app is served from one place, so
  only a stale tab can hit this.
- **Triumph! is usable but plain until the later changes.** A river defaults to 5.1 MU wide,
  while the rules allow 1 to 2 MU. `triumph-terrain` fixes the sizes.
- **`triumph-troops` and `players-and-factions` both change units,** so building them at the
  same time means rebasing.
- **Terrain already placed on a line.** The x = ±160 lines do two jobs, terrain boxes and centre
  third. They are the same lines in the rules, because each box is 16 MU wide.

## Sources

- Triumph! rules: 3.2 (1 MU = 20 mm for 40 mm bases), 4.2 and 4.3 (48 × 32 MU board, terrain
  boxes of 16 × 16 MU), 13.1 (six-sided dice), 14.2 to 14.4 (terrain types), 28.3 and 28.4
  (camps in the centre third, troops within 8 MU of the base edge), Appendix A (base depths of
  15, 20, 30 and 40 mm).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". The table becomes 960 × 640 mm with
two tinted zones. Add a unit from the Add menu, drag it and read the distance in MU. Open the
Edit, Game and Dice controls to see what is gone. Then start a Generic game: everything is back.
