# Architecture

How the product is built **today**. Behaviour is in `openspec/specs/`; this file covers the
technical side: packages, patterns, the main modules and how they're tested. Each section links
to the archived `design.md` that made the decision, with the alternatives it rejected.

Kept current by the archive step: every archive PR updates this file with what its change
added or replaced (`docs/factory/conventions.md`). A change's own `design.md` describes only
what that change adds. Read this file first, then the design.

Decisions from: [walking skeleton] (WS), [stands on the table] (SOT), [measuring] (MEA),
[units and formations] (UAF), [regiment composition] (REG), [movement feedback] (MOV),
[undo and redo] (UR), [box select] (BOX), [dice] (DICE), [table mat] (MAT), [terrain] (TER),
[wheeling] (WHL), [tokens] (TOK), [tenth-mm positions] (TMP), [wheeling feedback] (WHF),
[toolbar redesign] (TBR), [contact snapping] (SNP), [block moves] (BLK), [loose tokens] (LT),
[reform and casualties] (RC), [table setup] (TS), [copy and paste] (CP), [game packs] (GP),
[Triumph! troops] (TRP), [Triumph! camps] (CMP), [Triumph! terrain] (TTR),
[players and factions] (PF), [Triumph! terrain wizard] (TTW), [Triumph! setup] (TSU),
[Triumph! card edges] (TCE), [Triumph! list import] (TLI),
[Triumph! casualties] (TCA), [better lighting] (BL), [homelab release] (HR),
[accounts] (ACC), [google sign-in] (GSI), [game lobby] (LOB), [shared table] (SHT).
The factory
itself is in [add-software-factory] and
`docs/factory/conventions.md`.

[walking skeleton]: ../openspec/changes/archive/2026-12-15-table-walking-skeleton/design.md
[stands on the table]: ../openspec/changes/archive/2026-12-15-stands-on-the-table/design.md
[measuring]: ../openspec/changes/archive/2026-12-15-measuring/design.md
[units and formations]: ../openspec/changes/archive/2026-12-16-units-and-formations/design.md
[regiment composition]: ../openspec/changes/archive/2026-12-16-regiment-composition/design.md
[movement feedback]: ../openspec/changes/archive/2026-12-16-movement-feedback/design.md
[undo and redo]: ../openspec/changes/archive/2026-12-16-undo-redo/design.md
[box select]: ../openspec/changes/archive/2026-12-16-box-select/design.md
[dice]: ../openspec/changes/archive/2026-12-17-dice/design.md
[table mat]: ../openspec/changes/archive/2026-12-17-table-mat/design.md
[terrain]: ../openspec/changes/archive/2026-12-17-terrain/design.md
[wheeling]: ../openspec/changes/archive/2026-12-17-wheeling/design.md
[tokens]: ../openspec/changes/archive/2026-12-17-tokens/design.md
[tenth-mm positions]: ../openspec/changes/archive/2026-12-17-tenth-mm-positions/design.md
[wheeling feedback]: ../openspec/changes/archive/2026-12-17-wheeling-feedback/design.md
[toolbar redesign]: ../openspec/changes/archive/2026-12-18-toolbar-redesign/design.md
[contact snapping]: ../openspec/changes/archive/2026-12-18-contact-snapping/design.md
[block moves]: ../openspec/changes/archive/2026-12-18-block-moves/design.md
[loose tokens]: ../openspec/changes/archive/2026-12-18-loose-tokens/design.md
[reform and casualties]: ../openspec/changes/archive/2026-12-21-reform-casualties/design.md
[table setup]: ../openspec/changes/archive/2026-12-21-table-setup/design.md
[copy and paste]: ../openspec/changes/archive/2026-12-21-copy-paste/design.md
[game packs]: ../openspec/changes/archive/2026-12-22-game-packs/design.md
[Triumph! troops]: ../openspec/changes/archive/2026-12-22-triumph-troops/design.md
[Triumph! camps]: ../openspec/changes/archive/2026-12-22-triumph-camps/design.md
[Triumph! terrain]: ../openspec/changes/archive/2026-12-22-triumph-terrain/design.md
[players and factions]: ../openspec/changes/archive/2026-12-23-players-factions/design.md
[Triumph! terrain wizard]: ../openspec/changes/archive/2026-12-24-triumph-terrain-wizard/design.md
[Triumph! setup]: ../openspec/changes/archive/2026-12-24-triumph-setup/design.md
[Triumph! card edges]: ../openspec/changes/archive/2026-12-24-triumph-card-edges/design.md
[Triumph! list import]: ../openspec/changes/archive/2026-12-24-triumph-list-import/design.md
[Triumph! casualties]: ../openspec/changes/archive/2026-12-25-triumph-casualties/design.md
[better lighting]: ../openspec/changes/archive/2026-12-31-better-lighting/design.md
[homelab release]: ../openspec/changes/archive/2026-12-31-homelab-release/design.md
[accounts]: ../openspec/changes/archive/2026-12-31-accounts/design.md
[google sign-in]: ../openspec/changes/archive/2027-01-01-google-sign-in/design.md
[game lobby]: ../openspec/changes/archive/2027-01-01-game-lobby/design.md
[shared table]: ../openspec/changes/archive/2027-01-01-shared-table/design.md
[add-software-factory]: ../openspec/changes/archive/2026-12-14-add-software-factory/design.md

## Packages

```
packages/core     pure TS, zod, nanoid           game state, commands, geometry, JSON codec, store
packages/app      vite, react, three, r3f,       src/logic/     pure view logic
                  tailwind, shadcn, zod,         src/renderer/  3D scene and input edges
                  zustand, react-router,         src/shell/     the table's toolbar, menus, wiring
                  better-auth, trpc              src/pages/     routes, account and games pages, header
packages/server   hono, better-auth, trpc,       serves app/dist and /api: accounts, email,
                  kysely, better-sqlite3, zod,   the lobby, the shared tables and the SQLite
                  node-cron, ws                  database
packages/factory  the `yarn factory` CLI          gates (protected path)
```

- `app → core` and `server → core`. `server` serves `packages/app/dist` as files and never
  imports `app`. `app` imports one type from `server`, the tRPC router's (`no-server-import.grit`). In
  `app`, imports point down: `pages → shell → renderer → logic`. (WS §1; ACC §3, §5)
- `core` has `"lib": ["es2024"]` and no DOM or Node types, and it may only import `zod` and
  `nanoid` (`noUndeclaredDependencies`). This keeps it reusable by an AI, a network host and
  headless tests. (WS §1)
- No barrels and no library builds. Packages export `"./*": "./src/*"` and are imported as
  `@wargaming/core/model/footprint.ts`. Node and Vite run TypeScript directly. (WS §1)

## Patterns every change follows

- **Pure functions over plain data.** Decisions return new data: `applyCommand`, `stepCamera`,
  `reduceDrag`, `reduceRotate`, `reduceSelection`. (WS §2c)
- **Thin edges.** Anything touching the DOM, Three, the render loop or storage is an
  `attach…`/`create…` factory function. It keeps state in a closure, calls the pure functions
  and returns `{ update(dt), dispose() }` or a store. Mutation happens only there and on Three
  objects. (WS §2c)
- **No classes** except `extends Error` (Grit plugin `no-classes.grit`). (WS §2c)
- **Zod is the source of truth** for every persisted or sent shape. Types are `z.infer`.
  Objects are `z.strictObject`, except those that read another app's format (`builder-list.ts`, TLI §4),
  and variants are discriminated unions on a tag (`shape`,
  `type`) with exhaustive switches. (WS §2, §2a)
- **All JSON goes through `core/src/codec.ts`** (`encodeJson`, `decodeJson`, which never
  throws), including `localStorage` and HTTP bodies. Lint bans `JSON` and `.json()` everywhere
  else. tRPC and Better Auth encode their own. (WS §2, §8; ACC §3)
- **View state is not game state.** Camera, selection, drag and turn previews, measurements,
  the theme and the units live in app stores and never enter `GameState`. (WS §2a; MEA)
- **View stores use Zustand; the game store doesn't.** A view store is a `create…Store()` over
  `createViewStore` (`renderer/view-store.ts`, on `zustand/vanilla`), or over Zustand's own
  `createStore` when its state is one boolean. It exposes `getState`, `subscribe` and its own
  actions, never `setState`, and decisions stay in the pure reducers of `logic/`.
  - `createViewStore`'s `set` notifies only when a field changes. Zustand's own notifies on every
    partial `setState`, and it hands listeners the state, so wrap one that takes optional
    arguments: `store.subscribe(() => invalidate())`.
  - Components read with `useStore(store, selector)`, and the game with `useGame(store, selector)`
    (`renderer/game-store-hooks.ts`). A selector that builds a list needs `useShallow`.
  - `App` creates the stores and passes them down, so tests pass their own. No global `create()`
    hooks, and no `persist`: stored shapes are specified and go through the codec.
  - The game store stays core's own: `dispatch` must be the only way in, and `core` imports only
    `zod` and `nanoid`. This replaces the walking skeleton's rejection of Zustand (WS §2) for view
    state only, since its "30-line store" had been copied into every view store.

## Core (`packages/core`)

- **State and commands.** `model/game-state.ts` (`GameStateSchema`: `table` `{ width, depth,
  mat }`, `terrain`, `stands`, `units`, `rolls`, optional `looseTokens`, optional `deployment`,
  optional `players`, optional `battle`, optional `armies`, optional `game`; `terrain` and `rolls` default to `[]` and
  `table.mat` to `grass` when missing, so older files and autosaves still load, and encoding
  always writes them; an ID is unique across stands, on and off the table, lost camps, units, terrain pieces, loose tokens and deployment zones and lines,
  and `idsInUse(state)` is the one list every adding command checks against),
  `model/mat.ts` (`MAT_IDS`, `MatSchema`: the mat is only an ID in core), `model/base.ts` (rect, round and oval bases), `model/ids.ts` (21-char nanoid).
  One module per command in `commands/`, each exporting its args schema and `apply`:
  `stand-move`, `stand-rotate`, `stands-move`, `stands-remove`, `unit-add`, `units-move`,
  `unit-rotate`, `units-wheel`, `units-turn`, `units-remove`, `unit-group`, `unit-ungroup`, `unit-rename`,
  `unit-formation`, `unit-reform`, `unit-swap` (shared checks in `unit-checks.ts`), `dice-roll`,
  `dice-reroll`, `table-set-mat`, `table-setup`, `terrain-add`, `terrain-move`, `terrain-rotate`,
  `terrain-resize`, `terrain-remove`, `terrain-set` (shared checks in `terrain-checks.ts`), and
  `unit-set-token`, `stand-set-wounds`, `tokens-clear`, and `loose-add`, `loose-move`,
  `loose-set-number`, `loose-remove` (shared checks in `loose-checks.ts`), `players-set`,
  `units-set-player`, and `table-paste`
  (lists of `unit.add` args, terrain pieces and loose tokens, at least one non-empty; `apply`
  folds the `apply` of `unit-add`, `terrain-add` and `loose-add` over them in that order and
  returns the first error, so a paste is one command and one undo step and does no placement).
  Triumph!'s own `stand-set-general`, `battle-set` and `army-*` commands are in `triumph/`.
  `apply-command.ts` dispatches with an exhaustive switch. Commands carry intent only; new IDs,
  names and random results travel in `args`, never generated inside `apply`. (WS §2, §2b; SOT
  §1; UAF §3; REG §3; DICE §2, §3; MAT §1; TER §3; TOK §2; LT §2; TS §2; CP §1; TRP §1; PF §2)
- **The game's pack.** Core knows only its ID: `model/game-id.ts` has `GAME_IDS` and
  `gameOf(state)`. `game` is `"triumph"` or **absent, never `undefined`**, for Generic, so
  Generic JSON and older files are unchanged. No command changes it, and core applies every
  command in any game. `new-game.ts` has `createNewGame` (the Generic sandbox),
  `createEmptyGame({ game, table, deployment })` and `newGameFor(game, newId)`, which reads how a
  game starts from `GAME_CATALOGUE`, so that the server can make one too. (GP §1; SHT §4)
- **Players.** (PF §1, §2) A player is a seat, a number from 1 to 8 (`model/seat.ts`), with a name, a
  colour ID and, in Triumph!, a faction.
  - `model/players.ts`: `PLAYER_COLOURS`, `PlayersSchema` (1–8 players, no seat, name or colour
    twice), `DEFAULT_PLAYERS`, `playersOf(state)`, `seatOfUnit(unit)` and `playerOfUnit(state, unit)`.
    The state's `players` is absent for the default two players, and a unit's `player` is absent for
    seat 1; `withPlayers` and `withPlayer` keep it so, and decoding refuses either written out. Every
    unit's seat must be taken.
  - `players.set` replaces the whole list, so a dialog's "Save" is one undo step, and refuses to
    drop a player who has units or an army (`player-has-units`). `units.set-player` hands units over.
    `unit.add`, and so `table.paste`, refuses a seat nobody has (`player-not-found`). Core knows only
    the limits 1 to 8; a pack's own limits are the dialog's.
  - `unit.group` refuses `player` in its args and stands of two players (`mixed-players`), and takes
    the player from the stands' units; `unit.ungroup` copies it.
  - Rejected: random player IDs (an old file would have to invent them), always writing the fields,
    the colour as the identity, an owner per stand, and separate add, rename and recolour commands.
- **Triumph! deployment.** (TSU §1) `triumph/battle.ts` has `BattleSchema` (`{ advantage, flankMarches,
  lateCamps, step }`), the state's optional `battle`: how far a deployment has got. `battleSteps`,
  `nextStep`, `stepSide` and `withLateCamp` work out the order, and the schema refuses a step the
  deployment doesn't have. It names sides (`a` far, `b` near) and not seats, so `players.set` can't
  leave it pointing at nobody. `battle.set` (`triumph/battle-set.ts`) replaces it, so every step is one
  undo step; `done` keeps the advantage in the state. Rejected: view state (a reload would lose it), a
  command per action, and the step as a number.
- **Triumph! troops.** (TRP §1; PF §3) Code only Triumph! uses lives in a `triumph/` folder, in core and
  in each layer of the app.
  - `triumph/troop.ts`: `TROOP_TYPE_IDS` (the 26 types in catalogue order) and `TroopSchema`
    `{ type, general?, halfPoints?, ally?, battleLine?, note? }`. The last four are what the stand keeps
    of its army list, so they follow it through every command. Worth is in half points, because stored
    numbers are whole, and absent when it is the type's cost (`TROOP_COSTS`). An index into the imported
    list was rejected: it dangles once a stand changes player or game. (TLI §2) `StandSchema` has an optional `troop`, absent when the
    stand has no type; `general` is `true` or absent, kept so by `withGeneral`. Core knows only
    the IDs: it doesn't check a stand's base against its type.
  - `stand.set-general { standId, general }` fails with `stand-not-found` or `no-troop`. Every other
    command spreads the stands it changes, so the troop rides along.
  - `triumph/generals.ts` keeps each player to one general. The newest wins in `stand.set-general`
    and `unit.add` (`withOnlyGeneral`); units handed over by `units.set-player` lose theirs when the
    player has one (`withArrivingGenerals`). Stands off the table count too. (TLI §3) The state's schema doesn't count generals, so old files
    load. Refusing a second general was rejected.
  - Rejected: the type on the unit (the player is on the unit), a free-form art ID and colour,
    and deriving the type from the unit's name.
- **Triumph! camps.** (CMP §1) A camp is a stand with an optional `camp`, its last field, holding
  its kind's ID (`triumph/camp.ts`: `CAMP_KIND_IDS`, `CampSchema`). `StandSchema` refuses a stand
  with both `troop` and `camp`, at the path `camp`, so commands that carry stands do too. Core
  checks neither its base nor how many there are. There is no camp command: the field rides along
  as `troop` does, and `stand.set-general` answers `no-troop`. Rejected: a 27th troop type (a camp
  has no fixed base and can't be the general), a terrain piece (no stand may overlap a camp), and
  recognising a camp by its unit's name.
- **Triumph! armies.** (TLI §1, §3; TCA §1, §2, §4) Every stand in `stands` is on the table, and geometry relies on it, so
  the others are in the state's optional `armies`: per seat, the imported list's name and battle cards, and
  `offTable`, the stands in `reserve`, set `aside`, in `garrison` of a camp or `lost`. A stand keeps its ID on
  and off the table. Every off-table stand has a troop, so lost camps are in the army's own optional `lostCamps`,
  absent when empty, with only their ID and kind.
  - `triumph/army.ts`: `ArmiesSchema`, `BATTLE_CARDS` and pure helpers (`armyOf`, `withArmy`, which drops
    an empty army and empty fields, `reserveOf`, `lostCampOf`, `garrisonOf`, `halfPointsOf`, `campKindOf`).
    `GameStateSchema` checks seats, IDs and garrisons across the state.
  - `army.import` replaces a player's units and army. `army.place` takes stands out of the reserve and
    adds whole units as `unit.add` does. `army.take-off` is its reverse, to the reserve, aside or
    lost, and with `lost` it takes camps too. `army.set-place` moves stands between the places, and
    `army.discard` drops them, and lost camps.
  - `triumph/losses.ts`: `lostHalfPoints(state, seat)` and `victorSeat(state)`, the one player who meets the
    victory condition or `null`. Both are worked out from the state and never stored, and in core because a
    network host or an AI will need them.
  - `triumph/garrison-follow.ts`: `applyCommand` runs `withGarrisonsFollowing` after each command that can
    take a camp away, so its garrison goes back to the reserve in the same undo step. `army.take-off` marks a lost camp's
    garrison lost before that, so it stays lost.
  - Rejected: a flag on `stands` (every geometry function would have to skip them), comparing the
    imported list with the table (hand-added, deleted and dismounted stands make it wrong), and view
    state (lost on reload, not undoable). For losses: a command of their own (the same as `army.take-off`),
    a flag on stands that stay in `stands`, off-table stands without a troop, and a number of sacked camps
    (the panel couldn't name them).
- **Triumph! army lists.** (PF §4) `triumph/army-lists.json` holds the 656 lists: ID, name, years,
  ratings, topographies and notes, and nothing else from their private source. `army-lists.ts` parses
  it once with a strict schema and exports `ARMY_LISTS`, `armyList(id)` and `FactionSchema`, a known
  list's ID, which a player's optional `faction` holds. It is in core because decoding checks the ID.
  IDs must never be dropped, or games naming them stop loading. Rejected: fetching the lists at
  runtime, and checking only the ID's pattern.
- **Tokens.** (TOK §1–§3)
  - `model/tokens.ts`: `TOKEN_KINDS` (a `const` tuple in catalogue order, so a kind is data),
    `UnitTokensSchema` (a non-empty list of `{ kind, count }`, count 1–99, one entry per kind
    in catalogue order, checked by a `superRefine`) and `WoundsSchema` (1–99). `UnitSchema`
    has an optional `tokens` after `standIds` and `StandSchema` an optional `wounds` after
    `facing`. Both are **absent, never `undefined`**, when empty: the helpers `withToken` and
    `withWounds` delete the key, so old files and every existing exact JSON are unchanged and
    in-memory states equal decoded ones. `tokenCount` and `sumTokens` (capped at 99) complete
    it. Rejected: top-level lists keyed by ID (every removal, refill and regroup would have to
    prune them), a `{ kind: count }` record (key order breaks canonical encoding) and stored
    zero counts.
  - Setting the current value, or clearing a kind no unit has, succeeds with an equal state,
    like `table.set-mat`. `stand.set-wounds` works on stands of close-order units too.
  - Every other command copies stands and units with spreads, so the fields ride along through
    moves, refills, swaps and formation changes. `unit.group` refuses `tokens` in its args and
    gives the new unit `sumTokens` of the units it absorbs whole; `unit.ungroup` copies the old
    unit's tokens to every new unit.
- **Terrain.** (TER §1–§3; TTR §1–§3)
  - `model/terrain-kinds.ts`: `TERRAIN_KINDS`, a `const` record of the 42 kinds keyed by ID,
    each `{ theme, type, category, size }` (four `THEMES`, nine `CATEGORIES`; `size` is the
    default area or path size or the model footprint). Names live in the app, as mat names do.
  - `model/terrain.ts`: `TerrainPieceSchema` (ID, kind, position, facing, `size`), with `size`
    a union on `type`: `area` (outline, width, depth, a height for hills), `path` (points as
    offsets at facing 0, and a width) or `model` (fixed footprint). A `superRefine` checks the
    size type, height and outline against the kind (a coast is a `shore` and nothing else is) and
    rejects repeated points. Areas are 20–3600 mm, up to the longest table edge. Storing the
    category on the piece and absolute path points were rejected.
  - `model/terrain-outline.ts`: `outlinePolygon(size)` (ovals of 360 vertices, rounded
    rectangles, three Chaikin-rounded blobs, and two with a flat side at the back: `half-oval`
    and `shore`) and `chaikin`, shared with path centre lines. `hasFlatSide(outline)`
    (`terrain-kinds.ts`) is the only test for an edge piece.
    `model/terrain-footprint.ts`: `terrainFootprint(piece)`, a turned and placed polygon or a
    path line with a half-width, with `containsPoint` and `distanceToEdge`. Only the trig table
    and `+ − × ÷ √`, so no determinism exception.
  - `model/terrain-edge.ts`: `edgePose(table, edge, size, along)`, where a piece with a flat side
    lies on a table edge, and `EDGE_FACINGS`. Half millimetres round towards the edge, so no gap
    shows. `terrain.resize` keeps a flat side on its line by moving the piece half the change in
    depth. An `edge` field on the piece was rejected: it could disagree with the facing.
  - `model/ground.ts`: `groundHeight(terrain, point)` (hills have a straight slope and a flat
    top, and are cut off at full height at a flat side; overlapping hills take the higher ground),
    `groundNormal` by central differences and `hillCrest(piece)`, the ends of a hill's crest line,
    with a per-piece cache of each hill's polygon and box. Drawing only: positions, distances
    and moves stay flat.
  - Only a piece's centre must be on the table. `terrain.move` clamps each axis to the range
    that keeps every listed piece's centre on it, so the app's drag preview equals the command.
    The clamp is `model/table-offset.ts` (`tableMoveRange`, `clampTableOffset`), over
    positions, shared with `loose.move`. (LT §2)
  - `terrain.set` replaces the whole list in one undo step, and the new pieces may reuse the IDs
    of the ones they replace. `table.paste` can only add, so it would have taken two commands. (TTW)
- **Loose tokens.** (LT §1–§3)
  - `model/loose-tokens.ts`: `LOOSE_KINDS` (a `const` tuple in catalogue order), `AREA_KINDS`,
    `LOOSE_DIAMETER = 40` and `LooseTokenSchema` (`{ id, kind, position, number? }`, whole-mm
    position, number 1–99). `looseTokens` is a non-empty list, **absent, never `undefined`**,
    when empty (`withLooseTokens` deletes the key), so every existing exact JSON is unchanged.
    Rejected: always writing `[]`, tokens as terrain kinds, stand-like entities.
  - `loose.add` carries the whole token (ID and objective number chosen by the app).
    `loose.set-number` with the current value succeeds with an equal state.
  - Coverage is computed, never stored: `looseFootprint(token)` is a circle of radius 20, and
    `coveringTokens(state, stand)` / `coveredStandIds(state)` use `footprintsOverlap` (touching
    doesn't count) after a bounding-circle reject. In core so an AI or rules engine can use it.
- **Table size and deployment.** (TS §1, §2)
  - `model/deployment.ts`: `ZONE_SIDES` (`a`, `b`, `neutral`), `ZoneSchema` (`{ id, name, side,
    outline }`, 3–200 tenth-mm points, no two consecutive equal, wrap-around included; the name
    1–40 once trimmed, stored as given), `DeploymentLineSchema` (`{ id, from, to }`) and
    `DeploymentSchema` (`{ zones, lines }`, at most 100 each, not both empty). `deployment` is
    **absent, never `undefined`**, when empty (`withDeployment` deletes the key), as with
    `looseTokens`. The state holds geometry only, never a catalogue map ID, so a drawn zone and a
    catalogue one look the same.
  - `table.setup { width, depth, deployment? }` sets the size and the deployment in one undo
    step. Sizes are `TableLengthSchema` (`model/table-size.ts`, whole mm 300–3600), used by the
    command only: the state's `table` keeps `> 0`, so no old file fails to load. It refuses
    (`off-table`) when a stand (`onTableLimits`), a terrain piece's centre or a loose token's
    centre would leave the new table, and checks new IDs against `idsInUse` minus the current
    deployment's own, so "Keep current" passes. Pieces are never clamped.
- **Dice.** `model/dice.ts`: `DieKindSchema` (`d6`, `d3`, `artillery`, `scatter`) and a
  `DICE` table per kind (name, six face labels, `value(face)`), so a die is data. `DieSchema`
  is one integer `face` per die (and a `heading` for Scatter); `RollSchema` is 1–50 dice, an
  optional target (2+ to 6+) and, for a reroll, its `which` and `indices`. `rerollIndices`
  picks the failed or successful D6s, and the reroll command, the app's draw and the panel
  all use it. `dice.roll` carries the drawn faces and a `seed` (for the tumble only, not
  stored); `dice.reroll` carries `which` and the new faces, and `apply` checks them against
  the latest roll (`no-roll`, `no-target`, `nothing-to-reroll`, `reroll-mismatch`). Rolls
  are ordinary history steps: undo, redo, save and load need nothing extra. A seeded PRNG in
  the game and reading results from physics were rejected. (DICE §1–§3)
- **Units.** (UAF §1, §2, §4; REG §1–§4)
  - `model/unit.ts` holds `UnitSchema`, `UnitNameSchema` and `FormationSchema`, a union on
    `type`: `close-order` (with `files`) or `skirmish` (with coherency distances). Every stand
    belongs to exactly one unit; cross-field rules (unique IDs, membership, close-order layout)
    are in the `GameStateSchema` `superRefine`.
  - Stands keep their own `position` (on the 0.1 mm grid) and `facing`, even in close order, so footprints,
    overlap, distance, measuring and rendering work on stands unchanged.
  - `model/formation.ts` holds the one close-order layout used by the decoder, every command
    and the app's previews. `slotSize` picks the most common base; `slotSpan` gives a base's
    block of slots (or `undefined`: it doesn't fit, error `base-misfit`); `packBlocks` places
    blocks first fit in unit order, front rank first; `closeOrderLayout` turns them into
    centres from the first stand, rounded with `roundPosition`. Positions stay derived from
    `standIds`, `files` and the first stand: no slots are stored. `relayFromSlot0` re-lays a
    reordered unit from the old slot 0 and is shared by `refill` (casualties refilled from the
    rear by one-slot stands), `unit.swap` and `unit.group`. Also `unitCentre` (bounding box
    of the taken blocks), `unitFacing`, `checkCloseOrder` and `closeOrderMisfit`.
    `closeOrderLayoutAbout` lays a close-order unit out about a given centre and facing
    (P₀ from the covered rectangle, then `closeOrderLayout`); `unit.reform` uses it. (RC §1) The
    `stand.*` commands refuse a stand of a close-order unit with more than one stand.
  - `model/stagger.ts`: `staggeredLayout`, rows of F and F + 1 stands about a centre and
    facing. `unit.formation`'s optional `stagger` re-lays a unit going to skirmish with it,
    and "Add unit" uses it for new skirmish units.
  - `unit.reform { unitId, formation, face, stagger? }` re-forms a unit about its old
    `unitCentre`: close order through `closeOrderLayoutAbout`, skirmish with `stagger` through
    `staggeredLayout` at the turned facing, then `placeNewUnit`. `face` is `FaceSchema`
    (front, right, back, left) and `FACE_TURNS` turns it into tenths, both in `model/unit.ts`.
    `unit.formation` stays for old histories. (RC §1)
  - `model/coherency.ts`: `inCoherency`, by `standDistance` with a 0.01 mm allowance.
    `model/leave-units.ts` prunes removed stands from their units.
- **Store.** `game-store.ts` is the single funnel for every change; a shared table has its own
  implementation of it ("Shared tables in the app"). Besides `getState`, `dispatch` and `subscribe` it has `undo`, `redo` (false and
  no notification when there is nothing to do), `getHistory`, `markSaved` and
  `load(replayed)`. Only successful commands are recorded. Subscribers hear every dispatch,
  undo, redo, load and `markSaved`. The app wraps it in `shell/app-store.ts`: `onApplied`
  fires only for dispatched commands, and the test-only `replace` is a `load` of a fresh
  history. (WS §2; UR §2)
- **History.** `history.ts` holds `History = { initial, commands, step, saved }` and pure
  operations on it: `startHistory`, `record` (drops the redo steps, and clears `saved` when it
  pointed past `step`), `undo`, `redo`, `canUndo`, `canRedo`, `markSaved`, `isUnsaved`
  (`saved !== step`). The store keeps a parallel `states` array, where `states[i]` is the
  state after `i` commands, so undo and redo just index into it and return the same object
  shown before. States share unchanged parts. Inverse commands and replay-on-undo were
  rejected; checkpoints plus replay are the fallback if memory ever matters. (UR §1)
- **The shared history.** (SHT §1, §2) `shared/` holds the rules of an online game's one history as pure
  functions, used by the server and the browsers.
  - `change.ts`: what a browser sends, `ChangeSchema`: a `command`, or an `undo` or `redo` with the `target` it
    means, each with a random `id`, which recognises a resend. A `players.set` also carries `replaces`, the hash of
    the players its sender was shown. `step.ts`: what the server sends, `{ seq, change, by, hash }`; `seq` is the
    place in the log.
  - `shared-history.ts`: `applyChange(history, change)` returns the next history or a refusal (a command's error
    code, `not-current`, `already-done` or `players-changed`). `countingEntries` works out which commands of a log
    count, and `historyFrom` replays them.
  - `state-hash.ts`: `hashState`, a synchronous 53-bit cyrb53 of the state's canonical JSON. It finds mistakes and
    version differences, not attacks.
  - CRDTs, operational transforms, IDs ordered by the browsers, an undo without a target and WebCrypto's
    asynchronous SHA-256 were rejected.
- **Game files.** `game-file.ts`: `GameFileSchema` (`format: "wargaming-game"`, `version: 1`,
  `initial`, `commands`, `step`) and `AutosaveSchema` (`{ file, saved }`), both encoded through
  the codec (`encodeGameFile`, `encodeAutosave`). `readGameFile` and `readAutosave` never trust
  their input. A loose probe tells `unsupported-version` from `not-a-game`, then they decode
  fully and replay every command through `applyCommand`, returning `{ history, states }` or an
  error `not-a-game | unsupported-version | damaged` (with `step`). The file name, which needs
  a date, comes from the app. (UR §3)
- **Determinism, so peers in any browser compute identical states.** Integers only (mm, tenths
  of a degree), except stand positions and the stand move commands' `to` and `by`, which are
  multiples of 0.1 mm (`PositionSchema`, `geometry.ts`). Terrain positions stay whole mm
  (`PointSchema`). `roundMm` is `Math.round` with `-0` turned into 0, for lengths and pointer
  input; `roundPosition` is `Math.round(v × 10) / 10` with `-0` turned into 0, for every
  computed stand position. Both give the same double in every engine. (TMP §1) Canonical encoding comes from
  Zod key order. `core/src/**` bans `Date`, `crypto`, `Math.random` and non-IEEE-exact `Math`
  functions (`core-determinism.grit`). (WS §2b)
- **Trigonometry.** `model/trig.ts` (`sinF`, `cosF`) is a 3,600-entry table of `Math.sin` and
  `Math.cos` rounded to 9 decimals, with a proven 10⁻¹³ margin from rounding midpoints. It is
  the only file the determinism plugin skips. (SOT §2)
- **Geometry.** (SOT §3, §4)
  - `model/footprint.ts`: a stand's base turned to its facing: `polygon`, `circle` or
    `ellipse`.
  - `model/clamp.ts`: `baseHalfExtents`, `onTableLimits`, `clampStandPosition`.
  - `model/support.ts`: `support(footprint, slack)`, the support function per shape, shared
    by overlap and distance. (MEA §1)
  - `model/overlap.ts`: GJK boolean test on footprints shrunk by 0.05 mm, with a
    bounding-circle broad phase. `blocks(a, b, state)` says whether two stands' overlap counts:
    pairs in the same close-order unit never do, because slot rounding lets them cross by
    under 0.1 mm. (UAF §2; TMP §1)
  - `model/distance.ts`: GJK distance with closest points (`{ distance, onA, onB }`):
    `footprintDistance`, `pointDistance`, and the stand wrappers `standDistance` and
    `standToPoint`. Distance 0 when touching or overlapping. Only `+ − × ÷` and `Math.sqrt`,
    so it needs no determinism exception. (MEA §1)
  - `model/placement.ts`: `moveGroup`, `rotateStand` and `rotateUnit` step back from a taken
    end to the closest free one (`rotateUnit` in 0.1° steps: close order turns slot 0 and
    re-lays the block, skirmish turns each centre about the centroid). `placeNewUnit` and
    `findFreeOffset` search a 5 mm grid for a free spot for a set of stands; `findFreeOffset`'s
    optional predicate is tried first, then dropped (TSU §4). Commands and
    previews both call these, so a preview always equals the command's result. (UAF §3)
    `straightOffset` limits an offset to a facing's line: it projects the offset onto the
    direction and clamps the signed length to the group's on-table range, so a straight move
    stops on its line at the edge instead of sliding along it. The result then goes through
    `moveGroup` as usual. (MOV §1)
    `wheelUnits(state, unitIds, pivot, turn)` is `rotateUnit` generalised: the centre is the
    pivot front corner, the members are every listed unit's stands (which never block each
    other), and `closestFreeTurn` walks from 0 to the relative `turn`. `rotateUnit` is a
    one-unit call of the same walk about its centre. `units.wheel { unitIds, pivot, turn }`
    names the pivot by side (`left`/`right`), so the corner is recomputed from the state, and
    it rejects units whose facings differ. Rejected: `unit.rotate` plus `units.move` (two
    history steps, a preview unequal to the result). (WHL §1, §3)
    `turnUnitsAboutCentre(state, unitIds, turn)` is the same walk about the unrounded centre
    of the `wheelFrame` corners. `units.turn { unitIds, turn }` turns units that share a
    facing together about it, with `units.wheel`'s checks shared as `unitGroupError` in
    `unit-checks.ts`. Rejected: a `centre` pivot on `units.wheel`, and one `unit.rotate` per
    unit (several history steps, each about its own centre). (BLK §1)
    `units.move` takes an optional `turn: { about, by }` (`TurnSchema`, shared with
    `units.wheel` from `geometry.ts`): `turnedGroup` turns the listed units about the point
    with no stepping, then `moveGroupFrom(state, turned, by)` runs `moveGroup`'s clamp and
    step-back from the turned stands; with no free step the state is unchanged. Without
    `turn` the path and canonical JSON are as before. Rejected: a new `units.place` command
    and `unit.rotate` plus `units.move` (two history steps). (SNP §1)
    Turned regiments stay in line without extra code: the first stand is rounded to 0.1 mm
    and every other slot is laid out from it and rounded on its own, so neighbours are within
    0.1 mm per axis and repeated turns don't drift (`state.turn-aligned`). (WHF §3)
  - `model/wheel.ts`: `wheelFrame(units, stands)` gives the front and rear corners and the
    width from the extremes of every footprint along the common facing, unrounded, so skirmish
    units, mixed bases and a short rear rank need no special case. (WHL §2)
  - `model/contact.ts`: `contactEdges(unit, stands)` gives a close-order unit the four sides
    of its `wheelFrame` and a skirmish unit each rect stand's footprint sides (round and oval
    none), each with an `outward` facing in tenths, so "opposite within 5°" is an integer
    test. `findSnap(state, unitIds, delta, { axis? })` tries every dragged/target edge pair
    that passes the angle test and a 0–5 mm gap, squares and closes the gap, aligns ends or
    midpoints within 5 mm, and returns `{ turn, about, by, contact }` for the first candidate
    (by motion, then turn, then unit order) whose implied `units.move` lands exactly there,
    retrying once 0.1 mm back for rounding. With `axis` (Shift) only unturned pairs along the
    axis count. Snapping in the app layer was rejected: the preview and command could drift.
    (SNP §2)

## App (`packages/app`)

- **Stack.** Vite 8, React 19, React Three Fiber 9 on Three r187 (no drei), Tailwind 4, and
  shadcn/ui vendored in `src/components/ui/` (`button`, `dropdown-menu`, `dialog`,
  `radio-group`, `input`, `textarea`, `label`, `sonner`, `select`, `tabs`, `tooltip`, `popover`, and `command`,
  which is built on `cmdk`). Icons come from
  `lucide-react`. (WS §3, §4; SOT §7; TER §5; TBR §2, §3; PF §8)
- **Pages.** (ACC §3, §5) `main.tsx` renders `pages/app-routes.tsx` (React Router 8 as a library) inside the
  theme and API providers.
  - `/play` is the table. `play-page.tsx` is a `lazy` route, so Three.js loads only there, and it makes no
    request to `/api/`: nothing under it may call `useSessionStatus`.
  - `/games/:id/table` is a shared table ("Shared tables in the app"), `lazy` too and without the header.
  - Every other page uses `page-layout.tsx`, with the header. The layout routes `UsernameRequired`, `SignedInOnly` and
    `SignedOutOnly` redirect by the session; the decisions are in `logic/page-access.ts`, and
    `logic/next-path.ts` keeps `?next=` inside the app. `/sign-in` and `/username` both carry `next`, so an invite link
    survives signing up with Google. (GSI §4)
  - `google-sign-in.tsx` holds the Google button and "Continue with Google"; `ways-to-sign-in.tsx` is the account page's
    section, decided in `logic/ways-to-sign-in.ts`. No Google button shows until `signInOptions` says yes. A failure
    comes back as `?error=`, which `logic/google-error.ts` turns into our message and the page drops from the address;
    Google's own description is never shown. (GSI §3, §4)
  - Who is signed in comes from Better Auth's `useSession` (`auth-client.ts`), which also renews the cookie. If the
    server doesn't answer, the player counts as signed out. The username, deletion and the lobby go
    through tRPC (`trpc-client.ts`) and TanStack Query.
  - Forms check with Zod on submit (`logic/form.ts`, and one `logic/…-form.ts` per form) and send one request at a
    time (`use-request.ts`). Both clients take a `fetch`, so browser tests pass a fake API.
  - The games pages, `games-page.tsx`, `new-game-page.tsx` and `game-page.tsx`, need an account and a username. The
    two that read share `lobby-query.tsx`: they ask again every 5 seconds while the tab is visible, a failed request
    keeps the old data and shows a message, and the interval is the only retry. An invite's secret is in the query
    string, so it survives `/sign-in`, and joining replaces the address with one without it. (LOB §6)
  - TanStack Router, wouter and a form library were rejected.
- **`src/logic/` is pure by lint.** It can't use DOM globals or import React or Three. It holds
  `camera.ts`, `camera-input.ts`, `drag.ts`, `rotate.ts`, `wheel.ts`, `wheel-feedback.ts`,
  `selection.ts`, `box-select.ts`,
  `turn-keys.ts`, `token-catalog.ts`, `token-row.ts`, `token-panel.ts`,
  `move-feedback.ts`, `snap-choice.ts`, `delete-selected.ts`, `clipboard.ts`, `unit-form.ts` (the form model shared by the unit dialogs),
  `casualties.ts` (`casualtyIds`, `casualtyForKey`, `casualtiesForm`: casualties are `stands.remove`),
  `unit-names.ts`, `unit-coherency.ts`, `unit-label.ts`, `theme.ts`, `measure.ts`
  (`reduceMeasure`, `resolveRuler`), `units.ts` (`formatDistance`, saved units),
  `game-keys.ts` (`gameShortcut`), `platform.ts` (`isMac`) and `game-file-name.ts`
  (`wargame-YYYY-MM-DD-HHmm.json` from local fields), `mats.ts` (`MATS`: each mat's name,
  base colour and texture URL, a `Record<Mat, …>`, and `MAT_ORDER`), and the dice and
  terrain modules below. (WS §7; SOT §5; MEA §2, §5; UAF §7; UR §4, §6; BOX §1; DICE §4–§7;
  MAT §1; TER §4–§7; TOK §4–§8)
- **Game packs.** A pack is data that says what a game offers. Components ask the pack; none
  tests for `"triumph"`. (GP §2, §5, §6; TRP §2; CMP §2; PF §5)
  - `logic/packs/pack.ts`: `PackSchema` (units, `formations`, how a new game starts, sizes, map
    groups, dice, terrain, tokens, `wounds`, bases, troop types, camps, fewest and most `players`, `factions`). It names sizes, maps, dice, terrain, troops
    and camps by catalogue ID, through `z.enum`s built from the catalogues. `generic.ts` and
    `logic/triumph/pack.ts` hold one constant each, and `index.ts` has `PACKS` and
    `PACK_ORDER`. Packs are bundled; JSON files and packs in core were rejected.
  - Each pack's name, player limits and new game come from `GAME_CATALOGUE` in `core/src/model/game-id.ts`, so that the server
    has them too. (LOB §4; SHT §4)
  - `renderer/pack-hooks.ts`: `usePack(store)` for components, `packOf(store)` for edges.
  - What a pack lacks is hidden, not disabled. `formations: false` is one flag for everything
    that follows from units being single stands: no Group, Reform, casualties or Ungroup, no X,
    and Alt read as not held where a press starts, so the drag
    and box reducers don't know about packs.
  - A pack with `troops` gets the troop form in "Add unit" and "General" in "Edit unit".
    Generic has none; Triumph! has all 26, the four `camps` and no `bases`.
  - Generic offers the first twelve token kinds and wounds; Triumph! offers its own four and no wounds.
    The Tokens panel also shows what the game already has. (TLI §8)
  - Generic allows 1 to 8 players without factions; Triumph! has exactly 2, with factions.
  - The dice panel, terrain gallery and table setup dialog filter their catalogues by the
    pack's IDs. Terrain already in a game is shown and edited whatever its kind.
  - A kind's name, type and limits aren't in the pack. Shared code asks one function per question
    with the game's ID (`kindLabel`, `terrainLimits`, `coastEdges`, `usesTriumphAreaForm`,
    `showsCrestLines`). Names in the pack's schema and a second set of kinds for Triumph! were
    rejected. (TTR §1)
- **Triumph! troops in the app.** (TRP §2, §3)
  - `logic/triumph/troops.ts`: `TROOPS`, a `Record<TroopTypeId, { name, group, depth }>`,
    `troopBase(type)` (40 mm wide) and `troopArtUrl(troop)`. The type is stored once, on the
    stand; its name, base and art are looked up.
  - `logic/triumph/troop-form.ts` reads the form: its `choice` is a troop type (1–24 stands) or a
    camp, and only the fields the choice shows are checked. `troop-row.ts`'s `troopRow`
    takes a list of troops and builds `table.paste` args for a one-stand skirmish unit each, side by side
    about (0, 0) with their fronts in line (TLI §7), and
    `shell/triumph/add-troops.ts` runs them through `pastePlan` at the camera's focus, or during a
    deployment in the player's place (below), so adding troops is one command and one undo step. It selects the units and leaves the clipboard
    alone. N `unit.add` commands and a `units.add` command were rejected.
- **Triumph! camps in the app.** (CMP §2, §3) `logic/triumph/camps.ts` has `CAMPS`, a
  `Record<CampKindId, { name }>`, and `campArtUrl(kind)`. `camp-form.ts` reads Width (4–16 MU) and
  Depth (1–4 MU) into whole mm, and `camp-row.ts`'s `campRow` builds `table.paste` args for one
  one-stand unit, which `add-troops.ts` adds exactly as it adds troops. A separate "Add camp" item
  and a fixed base were rejected.
- **Triumph! terrain in the app.** (TTR §1)
  - `logic/triumph/terrain.ts`: the 15 kinds Triumph! offers with its names and types, the limits
    and starting values of streams, roads, coasts and areas (Small or Large, Ordinary or Edge) as
    data in MU, and `legalAreaSize`. Irregular outlines don't fill their Width × Depth, so
    `smallestAcross` measures the outline's convex hull.
  - `logic/triumph/terrain-form.ts` is the form model of a Triumph! area and
    `shell/triumph/terrain-form.tsx` its fields, used by the gallery and "Edit terrain". Pieces of
    kinds Triumph! doesn't offer, and coasts, keep the shared form.
- **The Triumph! terrain wizard.** (TTW §1–§4) The rules are pure functions over plain data in
  `logic/triumph/`. The wizard, titled "Set up battle", keeps its state in its dialog; its results are
  a `players.set` when a faction changed, an `army.import` per imported list (TLI §5), a `battle.set` and a `terrain.set`. (TSU §2)
  - `terrain-cards.ts`: `TERRAIN_CARDS`, the 36 cards as data (six `{ box, sides }`, two stream ends,
    a coast side), `turned`, `cardNumber`, and `boxRect` and `locationRect` in table mm, which the SVG
    and the overlay share, so they can't disagree. `terrainCardsFit` offers the menu items in
    Triumph! and enables them at 960 × 640 mm. `terrain-card-text.ts` is the card in words. Images of
    the published cards were rejected: they are the publisher's artwork. `locationShape` makes the half
    discs, locations 1 and 5, Edge and the others Ordinary, for the drawing and the layout alike, so the
    player chooses no Shape. Rejected: a flag on each location (it is the same on every card), deriving
    it from the sides (some full discs also touch only a table edge) and keeping the choice. (TCE §1)
  - `terrain-rules.ts`: the types, limits and piece counts of each topography, and `pickPieces`.
    `terrain-wizard.ts`: the steps as a reducer (`startWizard`, `wizardReducer`, `canRoll`,
    `canGoNext`). `startWizard` takes the two players' names and factions. (TSU §2)
  - `army-fields.ts` turns a faction's army list into the fields of the first step: fixed when the list
    has one entry, a choice starting at "Choose…" when it has several, typed without a faction. The
    first entry isn't preselected, because a wrong rating is easily missed.
    `shell/triumph/save-factions.ts` saves changed factions in one `players.set`. (TSU §2)
  - `battle-edges.ts`: the game's first player is side `a` at the far edge and the second side `b` at
    the near one, whatever their seats. (TSU §1)
  - `terrain-layout.ts`: `layOut(card, pieces, random)` tries at random: the coast, then each area in
    one of 30 positions against its card's sides, then the stream. After a failed try each area is
    drawn again no larger than before, down to its minimum, because at larger sizes card 33 has no
    room for a stream. It gives up after 500 tries. An exact packing solver was rejected: tries are
    enough, and variety is wanted.
  - `terrain-stream.ts`: `layStream` searches a 10 mm grid over the stream's two boxes for the
    cheapest way round the areas, with random costs so that streams wind, then thins the route and
    checks the smoothed footprint, since smoothing cuts corners.
  - Rolls and cards are ordinary `dice.roll`s (`shell/triumph/terrain-rolls.ts`), so they tumble and
    stay in the log. `shell/triumph/place-terrain.ts` dispatches the `battle.set` that
    starts the deployment, then the `terrain.set`, so one undo takes back only the terrain, and turns
    terrain mode off, since units come next. (TSU §2)
- **Triumph! deployment in the app.** (TSU §3, §4) A guide that checks nothing: players know their rules
  and may have house rules.
  - `logic/triumph/deployment-text.ts`: `deploymentShown`, the one test for whether a deployment is on
    screen, the card's heading and lines, with those of the list's camp cards (TLI), its buttons and the `battle` each sets, and `deploymentSeat`,
    whose step it is. The texts are our own words, not the rulebook's. There is no "Back": undo goes back.
  - `logic/triumph/deployment-place.ts`: `deploymentPlace` turns the far player's row to face the enemy
    and gives the target nearest the focus in the player's zone, or on their edge for a camp, and the
    predicate `pastePlan` passes to `findFreeOffset`. It follows the player chosen in "Add unit", not
    the step's, so adding for the other player works too.
- **Triumph! armies in the app.** (TLI §4–§7; TCA §3, §5) Lists come from Triumph! Army Builder as JSON the player
  pastes. Core knows nothing of that format.
  - `logic/triumph/builder-list.ts`: `readBuilderList(text)` gives the list or an error as a tag, and
    `import-list.ts` the dialog's texts and the `army.import`. Unknown fields are ignored, because the
    builder adds some without raising its version. `builder-codes.ts` maps its troop codes. The builder's
    sample lists, which are invented, are fixtures in `app/test/fixtures/triumph-army-builder/`. Rejected:
    a file picker (the builder has no file), a clipboard button (Firefox and Safari ask for permission)
    and fetching by share link (needs CORS and an endpoint in the builder).
  - `army-panel.ts` works out the "Armies" panel's sections, rows and choice from the state, with the
    losses and the victory text; each row says which button it has. `points.ts` words the points.
  - `army-place.ts`: `armyPlaceArgs` puts the chosen stands in a `troopRow`, placed as "Add unit" places
    one. "Place as…" only changes the troops in the args, so it needs no command of its own.
  - `take-off.ts`: "Take off the table", and `deleteTakeOff`, which `delete-selected.ts` asks first: while
    the "Deployment" card shows, Delete puts an imported army's stands back in reserve, and once the `battle`
    is `done` it loses troops and camps. A game without a `battle` has no moment when it starts, so there
    Delete only removes, as Cut always does. Rejected: a "Start battle" item, and counting every Delete.
- **Players in the app.** (PF §3, §6–§8)
  - `logic/player-colours.ts`: `PLAYER_COLOUR_CATALOG`, each colour's name and value. Red and blue are
    `SIDE_COLOURS`, so the default players match deployment zones A and B. White and black were
    rejected: they hide the front marker and the troop art's ink.
  - `logic/players-form.ts` is the form model of the "Players" dialog; its `playersCommand` is `null`
    when nothing changed. `logic/player-field.ts` gives the Player field of "Add unit" its players
    and starting seat (the deployment step's player first; TSU §3), and `logic/player-menu.ts` the "Player" submenu its marked seat and command.
  - `logic/triumph/factions.ts`: `searchLists` (every word typed, ignoring case and accents),
    `listLabel` and `listSummary`. `cmdk`'s own fuzzy filter is off.
- **Tokens in the app.** (TOK §4–§8)
  - `logic/token-catalog.ts`: `TOKEN_CATALOG`, a `Record<TokenKind, { name, colour, glyph }>`,
    where `glyph` is SVG path data in a 24 × 24 view box drawn for this repo. The panel draws it
    as an inline `<svg>`; discs draw it into a canvas through `Path2D` (`token-disc-art.ts`,
    cached per kind and count), so there are no loading states. SVG files loaded at runtime
    were rejected until packs need them.
  - `logic/token-row.ts`: `tokenRow(unit, stands)`, the 25 mm discs in a row just behind the
    unit, centred on `unitCentre` and turned to `unitFacing`, unrounded (drawing only).
  - `logic/token-panel.ts`: `panelUnit` (the one selected unit, or null), `tokenRows` and
    `woundRows` (counts, enabled states and each button's next count).
  - `logic/unit-label.ts` joins the unit's and its player's names, then adds the tokens, the hovered stand's wounds and "Under …" for each
    area token covering the stand (`coveringTokens`). (LT §10)
- **Loose tokens in the app.** (LT §4–§10)
  - `logic/loose-catalog.ts`: `LOOSE_CATALOG`, a `Record<LooseKind, { name, colour, glyph }>`
    like `TOKEN_CATALOG`.
  - `logic/loose-drag.ts`: the drag reducer, offset rounded to whole mm and clamped with core's
    `clampTableOffset`, so the preview equals `loose.move`; `renderer/loose-drag-controller.ts`
    runs it for `drag-input-edge.ts`.
  - `logic/loose-panel.ts`: `nextObjectiveNumber` (lowest free 1–99), `addLooseArgs` (at the
    view's centre, rounded, clamped, numbered) and the Number row model.
- **Clipboard in the app.** (CP §2–§7; GP §7; PF §3)
  - `logic/clipboard.ts`: `ClipboardSchema` (`{ format: "wargaming-clipboard", version: 1,
    game?, paste }`, the paste being `table.paste` args stored as copied, old IDs and positions
    included), `readClipboard` (never throws; anything unreadable is an empty clipboard),
    `usableClipboard` (`null` for a copy from a game with another pack, which stays stored; GP §7),
    `encodeClipboard`, `copySelection` (units in game order; Alt-selected stands as one
    skirmish unit with the first stand's unit's name and coherency, or the "Add unit" skirmish
    defaults when that unit is in close order; loose tokens; or, in terrain mode, pieces) and
    `pastePlan(game, clipboard, target, newId)`: a whole-mm offset from the centre of the
    clipboard's stand, piece and token positions to the target, `findFreeOffset` for the units
    as one block (`"no-room"` when it fails), `clampTableOffset` for pieces and tokens, new IDs
    everywhere, `pastedName` (`logic/unit-names.ts`: "Spearmen" → "Spearmen 2", at most 40
    characters) and the lowest free objective numbers.
  - `adaptedCopies(game, copies)` gives copies whose seat nobody has to the first player, and makes a
    copied general ordinary when its player already has one. `pasteClipboard` calls it before
    `pastePlan`, not in it: "Add unit" in Triumph! also uses `pastePlan`, and there the new general
    wins.
  - The shell's `pasteClipboard(target)` switches terrain mode to match what is pasted,
    dispatches one `table.paste` and selects the copies; `cutSelection()` stores the copy and
    then dispatches the remove "Delete" uses. The menu item pastes at the camera's focus,
    Ctrl+V at `renderer/pointer-point.ts`'s last table point under the pointer (forgotten on
    `pointerleave`), falling back to the focus. The system clipboard was rejected: reading it
    from a menu item prompts for permission.
 (DICE §4–§7)
  - `core/src/dice-draw.ts` (`drawRoll`, `drawReroll`), pure so the server can draw too, turns an injected source of unsigned
    32-bit integers into command args, with rejection sampling so there is no modulo bias.
    `drawInteger` and `drawItem` do the same for other random choices, such as a terrain layout.
    The real source is `shell/random.ts` (`cryptoRandom`, `crypto.getRandomValues`); `App`
    takes an optional `random` prop, so browser tests pin results. At a shared table the roller's
    browser draws too.
  - `logic/dice-summary.ts` (`rollSummary`, `logLine`, `faceCounts`) and
    `logic/dice-controls.ts` (`reduceControls`: 0–50 per kind, 50 in all, the target) feed the
    panel.
  - `logic/dice-tray.ts`: `trayRect` (200 × 300 mm, 30 mm off the west edge, since panels cover the
    right of the view and armies deploy at the near edge; TSU §5), `cellCentre`
    and `restPose`, which turns the drawn face up (by the face layout in `dice-faces.ts`, ported
    from tow-dice) and yaws Scatter dice to their heading. `logic/dice-tumble.ts`:
    `tumblePose(seed, i, rest, ms)`, a pure scripted tumble (splitmix32 from the seed) that
    lands exactly on `rest` at 1200 ms. No physics, so every viewer sees the same throw.
  - `logic/camera.ts`: `frameRect` frames any rectangle (`initialCamera` uses it for the
    table) in the view left of an inset of covered pixels, `lookAtTray` frames the tray
    beside the open panels (`PANEL_WIDTH` each, from the dice and tokens stores), and
    `clampFocus`'s west limit reaches the tray's far edge.
- **Table setup in the app.** (TS §3, §4, §6, §7)
  - Core's `table-setup.ts`: `SIZE_PRESETS` (6 × 4, 4 × 4, 3 × 3, 3 × 2 and 2 × 2 ft, Battle
    March 44 × 30", Triumph! 960 × 640 mm), `MAP_GROUPS` (The Old World, Battle March,
    Triumph!, Grids; a group may set a preset size) of `MapDef`s `{ id, name, mirrorable,
    layout(size) }` returning ID-less drafts built with `rect`, `poly`, `inMm` (inches × 25.4 to
    0.1 mm) and `gridLines`, `mirror` (x → −x, −0 normalised) and `withIds`. The zones'
    `SIDE_COLOURS` (theme-independent) are in `logic/side-colours.ts`. Close Encounter's arc is a literal table of 19 points, so peers never
    depend on an engine's trig. A map is data, and a pack offers map groups by ID.
  - `logic/table-setup-form.ts`: the dialog's pure form model (`initialForm`, `reduceForm` with
    the size-follows-map and mirror rules, `fieldErrors` parsing in the chosen units as
    `terrain-form.ts` does, and `setupCommand`, which returns `table.setup` args or `null` when
    nothing changed).
  - `shell/table-setup-dialog.tsx`: Size and Deployment `Select`s (grouped by catalogue
    group, plus "Keep current" and "None"), Width and Depth `Input`s, a Mirror `Checkbox`
    (`components/ui/checkbox.tsx`, vendored from shadcn/ui) and "Apply", which dispatches one
    `table.setup` and shows an `off-table` refusal inline. `table-menu.tsx` owns its open state.
  - The view follows the size: an apply that changes it calls `requestReset` (the Home
    overview of the new table), and `useFocusFollowsTable` in `table-view.tsx` re-runs
    `clampFocus` whenever the table's size changes, undo and redo included. The tray is already
    derived from the size.
  - `logic/show-deployment.ts` (`readShowDeployment`: anything but JSON `false` means on) and
    `renderer/show-deployment-store.ts` hold "Show deployment" in
    `localStorage["wargaming.show-deployment"]`; applying a deployment turns it on.
- **Terrain in the app.** (TER §4–§7; TTR §2, §4)
  - `logic/terrain-catalog.ts`: per kind its name, theme order, thumbnail URL and model recipe
    (CC0 parts `{ file, offset, turn, scale }`, or a builder from `terrain-builders.ts`: ruined
    temple, standing stones, comms tower, containers, ford, bridge lengths); per category its name
    and placeholder colour. A `Record` keyed by the core kind, so a missing kind is a type error.
  - `logic/terrain-form.ts`: the form model shared by the gallery and "Edit terrain" (parsing
    in the chosen units, `Math.round` to mm, range messages, defaults from the kind, `changed`).
    A coast asks for its edge and depth only.
  - `logic/terrain-edge-place.ts`: where the gallery puts a half oval (`halfOvalPose`, on the edge
    nearest the camera's focus) and a coast (`coastPlacement`, along a whole edge), both through
    core's `edgePose`.
  - `logic/terrain-scatter.ts`: `scatter(piece)`, the trees, crops, rocks, reeds, houses and fence
    posts of an area or path, from a mulberry32 PRNG seeded by the FNV-1a hash of the piece ID, so
    every player sees the same scatter. A village's houses keep a minimum distance; those that
    don't fit are left out. `terrain-water.ts` shapes an oasis's pool and a coast's water.
  - Pure reducers for terrain mode: `terrain-selection.ts` (click, Shift+click, clear, select
    all), `terrain-drag.ts` (clamped with the core's `terrain.move` range; with Snap on, a
    single edge piece within 10 mm of its edge's line lands on it), `terrain-turn.ts`,
    `path-draw.ts` (points 5 mm apart, at most 100, finished to `{ position, points }`),
    `terrain-label.ts`, `terrain-highlight.ts` and `terrain-thumbnail.ts`.
  - `logic/terrain-mode.ts`: `switchTerrainMode(stores, on)` clears the stand selection and
    turns measure mode off. Measure mode, "Add unit", `replaceGame` and "New game" turn terrain
    mode off.
- **The camera pose carries its up.** `CameraPose` is `{ eye, target, up }`; `up` is the yaw's
  direction tilted to stay perpendicular to the view, and `applyPose` sets `camera.up` from it
  before `lookAt`, so a top-down view (pitch 0°) keeps the yaw. (BOX §8)
- **The units follow the game.** `Units` is `"in" | "cm" | "mu"`; `UnitsChoice`, which is stored
  and set in the menu, is only `"in" | "cm"`. `createUnitsStore` takes the game store:
  its `units` is `"mu"` (20 mm) when the pack fixes its units, else the player's choice, and it
  notifies when a new or loaded game changes that. Its `choice` is the player's choice, used by
  the menu and the Chain and Spread fields, which are never in MU. (GP §3)
- **"Units" is taken.** In `app`, `units-…` means measuring units (`units-store.ts`,
  `logic/units.ts`, the "Units" menu). Modules about game units are named `unit-…` or
  `formation-…`. (UAF Context)
- **Selection is units, stands or loose tokens.** `logic/selection.ts` holds
  `{ kind: "units" | "stands" | "loose"; ids }`, never mixed: a `LooseHit` replaces a units or
  stands selection and a `StandHit` a loose one; `boxed` and `all` never catch tokens.
  `selectedStandIds` and `turnTarget` return nothing for `"loose"`. A separate loose
  selection store was rejected. (LT §5) A click selects a whole unit; Alt (Option on macOS)
  works on a single stand of a skirmish unit. `selectedStandIds` drives highlighting and
  dragging, and `turnTarget` (a unit, a stand that may turn alone, several units that
  share a facing, or none) drives the handle and Q/E. (UAF §5; BLK §3) `reduceSelection` is the only way the selection changes; besides clicks
  it takes `boxed` (the stands a box caught, in game order: their units, or with Alt the
  stands; Shift adds and never removes) and `all` (every unit in game order). (BOX §2, §7)
- **Box select.** `logic/box-select.ts`: `reduceBox` (press, move, release, Escape; a press
  and release on one pixel stays a click) and `caughtStandIds(game, rect, project)`, which
  keeps the stands whose projected centre is inside the screen rectangle, with an injected
  projection so it is unit-tested. Projecting centres was chosen over casting the box onto
  the table, which breaks for corners above the horizon. (BOX §1)
- **R3F is a thin layer.** (WS §3)
  - Input comes from DOM events on the canvas, hit-tested with our own `Raycaster` against
    named objects. R3F pointer events are off.
  - One `useFrame` calls each edge's `update(dt)`, and per-frame work mutates Three objects
    directly.
  - Each stand component subscribes only to its own stand and its selection flag.
- **Edges** (`src/renderer/`), attached in `table-view.tsx`:
  - `camera-input-edge.ts` handles pan keys by `event.code`, edge pan, orbit, zoom to the
    cursor and drag pan: a middle-button drag, or a left drag with Space held, grabs the table
    point under the pointer and `grabPan` keeps it there (`CameraInput.panning`,
    `spaceHeld`). It prevents Space over the view and the middle press's autoscroll. Edge pan
    runs only while `edgeDrag` is set: the drag, terrain and measure edges send
    `{ type: "edge-drag", active }` when a stand, piece, selection box, ruler or range drag
    starts and ends. Those edges ignore a middle press and a left press with Space held
    (`spaceHeld`). `table-view.tsx` shows `grabbing` while panning and `grab` while Space
    is held, ahead of the drag cursor. (TBR §8)
  - `drag-input-edge.ts` moves the selection: `units.move` for units, `stand.move` or
    `stands.move` for Alt-selected stands. Alt-dragging one stand of a close-order unit is a
    swap: `reduceDrag` tracks the stand under the pointer in the same unit (`swap.targetId`,
    published as the hover store's swap target) and releases `unit.swap`. (REG §5) It hit-tests the rotate handle via
    `rotate-controller.ts`, feeds the hover store on `pointermove`, and prevents Alt `keyup`
    over the canvas (Windows Firefox opens its menu bar otherwise). The rotate handle sits
    behind the unit's footprints (−facing), and dragging it faces the unit away from the
    pointer, so the handle stays under it; terrain's subject keeps its handle in front.
    (UAF §5, §6; WHL §6) A `HandlePose`'s `facing` is the bearing from what the handle turns
    to its ball, and `RotateHandle` draws its 15 mm stick along local +z from the ball, so
    every stick reaches from the footprint or corner out to the ball. (WHF §1)
    For a block `TurnTarget` (`{ kind: "units"; unitIds }`) the handle turns the units about
    their frame centre with core's `turnUnitsAboutCentre` and releases `units.turn` with the
    drawn turn; Q/E send `units.turn` ±15° (1° with Shift). (BLK §3)
    Wheel handles are a second `TurnSubject` of `rotate-controller.ts`, whose `handle()`
    returns a list of poses: `logic/wheel.ts`'s `wheelTarget` offers them only for selected
    units that share a facing, `wheelHandlePoses` puts each ball 15 mm from its rear corner,
    back and out at 45°, and `reduceWheel` turns the drag into a signed turn about the
    opposite front corner. With Shift, the move event carries the chosen units and the
    travelling corner's arc is rounded to a whole inch or centimetre, the turn following to
    0.1° and capped at 180°; the rotate handle keeps its 15° snap. (WHF §2, §4) The drawn stands come from core's `wheelUnits`, so the
    preview equals the `units.wheel` it releases. A wheel in progress counts as `busy()`.
    Rejected: a separate wheel controller duplicating Shift, Escape and busy. (WHL §4)
    A drag stores its `axis` at the press (the grabbed unit's facing, or the grabbed stand's
    for a stands drag). Shift is read live from `pointermove`, `keydown` and `keyup`; while it
    is held, `nextDelta` passes the target through `straightOffset`, and a Shift change marks
    the preview stale so it redraws with the pointer still. On each move `nextDelta` picks
    the facing line or the line across it (`axis + 900`), whichever the target's component
    is larger along by more than 0.1 mm (ties keep the facing line), and passes that line to
    `straightOffset` and the snap's `{ axis }`. (BLK §2) Shift at the press still adds to
    the selection. A swap ignores Shift. After each `reduce` the controller publishes the drag
    state to `drag-store.ts`. (MOV §2, §3)
    Unit drags snap: the `move` event carries `snap` (the toggle is on and neither Ctrl nor
    Meta is held, tracked live like Shift), and `nextDelta` stores core's `findSnap` result
    on the `dragging` state; held, swap and Alt drags never snap. `drawnStand` returns each
    stand's position and facing from the same core transform the command applies, and
    `moveCommand` releases one `units.move` with the snap's `by` and, if it turned, its
    `turn`. (SNP §3)
    A left press without Ctrl on empty table (no handle, no stand, a `picker.tableAt` point)
    goes to `box-controller.ts`. Its `frame()` runs after the camera edge and re-projects the
    pressed table point (`picker.screenAt`), so the corner stays pinned through edge pans; it
    recomputes the rectangle, the catch and the preview at most once a frame, and places the
    `selection-box.tsx` DOM rectangle (`data-testid="selection-box"`) through a ref. A box
    that has moved counts as `busy()`, which pauses Q/E, Delete, undo, redo, the rotate handle
    and the unit label, and Escape ends it with the selection unchanged. (BOX §4, §5)
    A press on a loose token (a stand wins; among tokens the highest list index, via
    `picker.looseAt`) is a third drag subject: it selects, drags through
    `loose-drag-controller.ts`, edge-pans like a stand drag, publishes the previewed
    positions to the drag store and releases `loose.move`; Escape cancels. No ghost or line.
    (LT §6, §7)
  - `stand-keys-edge.ts` handles Q/E on the `turnTarget`, Delete/Backspace (`units.remove`,
    `stands.remove` or `loose.remove`), X (a casualty from the one selected unit, by
    `event.code`, ignored while Ctrl or Meta is held so Ctrl+X only cuts, and in a pack without
    formations) and Escape. (UAF §6; LT §10; RC §3; CP §5; GP §5)
  - `game-keys-edge.ts` handles the game shortcuts by the character typed (`event.key`, so
    Ctrl+Z follows the layout): Cmd on macOS, Ctrl elsewhere; Z undo, Shift+Z redo, Ctrl+Y
    redo off macOS, S save, O load, A select all, X cut, C copy, V paste. It prevents the
    browser's own action. Cut, copy and paste are off in measure mode; the shell passes no
    handler when the item is disabled, and none for cut and copy while text on the page is
    selected, so the browser keeps the key then. Undo
    and redo are off in measure mode and while `busy()`; save, load and select all are not
    affected by measure mode. `onSave`, `onLoad` and `onSelectAll` come from the shell
    through `TableView`. (UR §4; BOX §7; CP §5)
  - `dice-animation-edge.ts` (`attachDiceAnimation`, over the pure `logic/dice-animation.ts`) starts a
    tumble clock per die on `onApplied` of `dice.roll` (only the rerolled dice for `dice.reroll`), and
    drops every clock when the game no longer shows the roll they land on (undo, redo, load), so those
    show dice at rest. Any other change, such as another player's move, leaves them tumbling. (SHT §6)
    Reduced motion is injected. `dice-poses.ts` (`attachDicePoses`) puts each `die:<i>` mesh at its
    pose every frame. (DICE §6)
  - `measure-input-edge.ts` turns left-drags into ruler and range measurements while measure
    mode is on, and owns the canvas cursor then (`crosshair`). `measure-keys-edge.ts` handles
    M/R by `event.code` and Escape in measure mode. (MEA §3) An anchor is a point, a stand
    or a loose token (`{ kind: "loose"; tokenId }`, measured from `looseFootprint`),
    picked in the order stand, token, table. (LT §9)
  - **Measure mode pauses the stand tools.** The drag and stand-keys edges take an `enabled()`
    callback that reads the measure store, so they are switched off rather than rewritten. The
    camera edge is untouched. The rotate handle and the "Delete" button also read the store.
    (MEA §3)
  - **Terrain mode pauses the stand tools too.** The drag, stand-keys, box and select-all
    handlers are enabled only when neither measure mode nor terrain mode is on. In terrain mode
    `terrain-input-edge.ts` owns the left button (picking, drag, the rotate handle, path
    drawing clicks and double-click, the cursor) and `terrain-keys-edge.ts` handles T, Q/E,
    Delete/Backspace, Escape, Enter and Backspace while drawing, and Ctrl+A. The rotate handle
    reuses `rotate-controller.ts` with a stand or a piece as its target. Each piece has an
    invisible `terrain-pick:<id>` proxy (its footprint extruded to its drawn height); the
    nearest hit whose point is on the table wins, and stand meshes are skipped. Picking by
    ground point was rejected: a click on a roof would pick what lies behind it. (TER §4)
  - Key handlers skip events that belong to menus, dialogs or form controls
    (`key-owners.ts`). (WS §3; SOT §5)
- **Stores.** Each store sits next to the game store: `camera-store.ts`,
  `selection-store.ts`, which prunes units and stands that leave the game and holds a box's
  preview (`preview`, `getShown`: highlights read the shown selection, everything else the
  real one, which changes only on release), `hover-store.ts`
  (the stand under the pointer, or `looseId` when no stand is), `covered-store.ts` (the
  covered stands, from the game store and the drag store's previews while `follow()`ed; each
  stand subscribes to its own flag), `drag-store.ts` (the drag state, published at most once a
  frame), `measure-store.ts`, `units-store.ts`, `snap-store.ts` (the "Snap" toggle, read by the
  drag edge at each move) and `dice-store.ts` (the panel's `open` and
  its counts and target, kept for the page's life, not saved), and `terrain-store.ts`
  (`{ mode, selection, drawing }`, pruning pieces that leave the game; read through
  `terrain-store-hooks.ts`), and `tokens-store.ts` (the Tokens panel's `open` and `focus`,
  the stand whose wound row is hovered, cleared when the panel closes; not saved), and
  `clipboard-store.ts` (`createClipboardStore(storage)`: `contents` and `set` over
  `localStorage["wargaming.clipboard"]`; `follow(window)` re-reads it on the `storage` event so a
  copy in another tab enables "Paste"; a failed write keeps the old clipboard, shows a toast
  and stops a Cut before its remove), and `last-player-store.ts` (the seat last added for in
  "Add unit", cleared when the game is replaced; not saved; PF §7), and `add-unit-store.ts` and
  `triumph/battle-wizard-store.ts` (whether "Add unit" and "Set up battle" are open, since each opens
  from two places; not saved; TSU §2, §3), and `triumph/armies-store.ts` (the "Armies" panel's `open`, the
  player to scroll to and the number chosen in each row, cut to what the rows have as the game changes;
  not saved; TLI §6). A measurement keeps its anchors (a point or a stand), not its ends, and is
  resolved against the game state on each render. (SOT §5; MEA §2)
- **Measurements on screen.** `measure-mesh.tsx` draws the ruler strip (`measure-ruler`) or the
  range ring (`measure-ring`: the footprint grown by the radius, from 256 support points)
  0.5 mm above the table in `MEASURE_COLOUR`. The label is a DOM element
  (`measure-label.tsx`, `data-testid="measure-label"`) projected over the canvas each frame,
  so it stays crisp and tests can read it. (MEA §4)
- **Units on screen.** Hovering a stand shows its unit's and player's names in `unit-label.tsx`
  (`data-testid="unit-label"`), projected like the measure label. A stand of an
  out-of-coherency skirmish unit gets a `stand-warning:<id>` outline in `WARNING_COLOUR`
  (`colours.ts`), distinct from the selection's amber. A swap target gets a thinner
  `stand-swap-target:<id>` outline in the selection colour. (UAF §7; REG §5)
- **Player colours on screen.** (PF §6) `stand-mesh.tsx` draws the base in its player's colour, from
  `usePlayerColour(store, standId)`, which returns a string, so a stand renders again only when its
  own colour changes. The front marker is off-white (`STAND_FRONT_COLOUR`); ghosts keep `STAND_COLOUR`.
  A coloured rim on a grey base was rejected.
- **Move feedback on screen.** `logic/move-feedback.ts`'s `moveFeedback(drag, game)` derives
  the ghosts (the dragged stands as the game state still has them), the line from the grabbed
  stand's start to `start + delta`, and its length. It is null when idle, before the drag
  selects, for a swap and for a held drag. `move-feedback-mesh.tsx` draws one
  `stand-ghost:<id>` per ghost (the base geometry shared with `stand-mesh.tsx` through
  `stand-base.tsx`, at opacity 0.35, never picked) and the `move-line` strip in the
  `measure` colour. `move-label.tsx` (`data-testid="move-label"`) is projected at the line's
  end, raised 24 px, and reads `formatDistance`. Nothing of it enters `GameState`; a straight
  move is an ordinary move command. (MOV §3, §4)
  A wheel adds a `drag-store.ts` entry `{ ghosts, pivot, from, to, radius, distanceMm }`
  (`logic/wheel-feedback.ts`): the same mesh draws its ghosts and a `wheel-arc` line in
  segments of at most 1°, and `move-label.tsx` shows `data-testid="wheel-label"` at `to`, the
  distance being `width × |turn| × π / 1800`. (WHL §5)
  While a drag is snapped, `moveFeedback` also gives `contact` (the shared stretch on the
  target edge), drawn as a `contact-line` strip in the same colour and exposed by the test
  bridge's `getMoveFeedback()`. (SNP §5)
- **Tokens on screen.** (TOK §5–§7)
  - `token-layer.tsx` draws one group per unit with tokens, subscribing to that unit and its
    stands, with a `token:<unit ID>:<kind>` disc per token, placed with `groundPose` like a
    stand. Discs have `raycast` disabled, so they are never picked, and may hang past the
    table's edge.
  - Previews: `token-preview.ts`'s `drawTokenRows(scene, game, previewed)` recomputes the rows
    of the units whose stands are previewed. `createGroupDrawer` (drag) and `drawStands`
    (turn and wheel) call it after placing the stands; when the preview ends, the layer's
    subscription puts the discs back.
  - `stand-mesh.tsx` draws `stand-wounds:<id>`, a 12 mm red pip on the base with its number
    (`wound-pip-art.ts`), joined to `DRAWN_PARTS` so previews move it, and a
    `stand-focus:<id>` outline in `FOCUS_COLOUR` while the panel's `focus` names the stand.
- **Troop and camp art on screen.** (TRP §5; CMP §4) `renderer/triumph/troop-art.tsx` draws
  `stand-art:<id>`, one transparent, matte quad on the base's top, its top edge towards the front, with a polygon offset
  against flicker and no raycast, so picking hits the base. It is in `DRAWN_PARTS`, so previews
  move it. A troop's art covers the base; a camp's is the largest square that fits, centred, as
  stretching or repeating it was rejected. The base's colour and front marker show through; painting colour and art into a
  canvas per stand was rejected because it hides the marker. `troop-textures.ts` caches the art
  of both by URL; while it loads, or if it fails, the stand is drawn without it. `App` takes an optional
  `troopTextures`, so browser tests pass a fake.
- **Loose tokens on screen.** (LT §4, §6, §8)
  - `loose-layer.tsx`: one `loose:<id>` disc per token (40 mm, 1 mm thick, a canvas texture per
    kind and number from `loose-disc-art.ts`), placed with `groundPose` and lifted 0.02 mm per
    list index so stacked discs never z-fight. Discs are pickable; a stand's 3 mm base hides
    the part under it by depth testing.
  - `loose-label.tsx` (`data-testid="loose-label"`) shows the hovered token's name, such as
    "Objective 2". `stand-mesh.tsx` draws a `stand-covered:<id>` outline in `COVER_COLOUR`,
    joined to `DRAWN_PARTS`, for each covered stand.
- **Deployment on screen.** (TS §5) `renderer/deployment-layer.tsx` draws one
  `deploy-zone:<id>` group per zone and one `deploy-line:<id>` per line while "Show deployment"
  is on. Zone fills are `refine(polygonMesh(outline))` draped at `groundHeight + 0.2` mm (under
  flat terrain at `+ 0.5`) in the side colour at opacity 0.25, without depth writes; edges are a
  1 mm half-width draped `pathMesh` in the opaque side colour; lines are white. The name
  (`deploy-label:<id>`) is a canvas texture on a refined, draped rectangle at the polygon's area
  centroid (`logic/polygon-centroid.ts`), depth-tested with `alphaTest`, so hills carry it and
  pieces standing on it hide it. All clip to the edge planes, and none is pickable: presses fall
  through to the table. Drawing labels with `depthTest false` was rejected: it painted names
  over pieces.
- **The table and its mat.** `table-mesh.tsx` draws one box with six materials: the top face
  (index 2) is a matte `MeshStandardMaterial` showing the mat's texture, repeated every
  300 mm from the south-west corner (`RepeatWrapping`, sRGB, maximum anisotropy, `name`
  `mat:<id>`), or the mat's base colour while it loads or if it fails; the other five share
  `TABLE_EDGE_COLOUR` (`colours.ts`). `mat-textures.ts`
  (`createMatTextures(load)`) is a `createTextureCache` (`texture-cache.ts`, shared with the troop
  art: `get(key)` → `loading`/`ready`/`failed`, each URL loaded at most once per page, never
  retried). It is provided through `MatTexturesProvider` and read with
  `useMatTexture`; `App` takes an optional `matTextures` prop, so browser tests pass a fake
  loader and never wait on the network. R3F's `useLoader` with Suspense was rejected: it hides
  the table and throws on a failed load. (MAT §4; TRP §5)
- **Lighting.** `renderer/lighting/`, with its decisions as data and pure functions in `logic/`. (BL)
  - `scene-lighting.tsx` holds the one sun (`sun`, its direction in `logic/sun.ts`), the mat's sky and
    the ground 70 mm down (`sky-ground`, a shadow-only plane). It follows the mat and the table's size in
    the store's own listener. Tone mapping is `NeutralToneMapping`: ACES turned player reds pink. (BL §2)
  - Skies: `SKIES` in `logic/sky-colours.ts` has one per mat, and `logic/sky.ts` turns it into colours.
    `sky-dome.ts` is the same formula as a shader, plus clouds. `sky-maps.ts` draws it once per mat into
    `scene.background` and, tinted towards grey so that colours stay recognisable, into
    `scene.environment`. Photographic skies and Three's `Sky` were rejected. (BL §1, §2)
  - Shadows: one 4096² map, its box fitted to the table and the tray by `logic/shadow-area.ts`.
    `shadowMap.autoUpdate` is off: `shadow-update.ts`, after the edges that move things, compares the casters with those of
    the last shadow draw and asks for a new one only if they differ. Meshes set `castShadow` and
    `receiveShadow` where they are declared; the default is neither, as overlays need. Cascaded maps and
    marking shadows stale by hand were rejected. (BL §3)
  - Bounced light: `bounced-light.ts` wraps Three's `LightProbeGridWebGL`, sized by
    `logic/probe-grid.ts` (at most 3000 probes). `bounce-edge.ts` runs `logic/bounce-schedule.ts`: 300 ms
    after the terrain, the mat, the table's size or a loaded model or texture changes, it works out a few
    probes per frame, pausing while the player is busy. A finished grid replaces the one in use as a
    whole, and `scene.environment` is null meanwhile, since the grid holds the sky. Stands, tokens, dice
    and overlays are hidden while probes render. Ambient occlusion in screen space and baked light maps
    were rejected. (BL §4)
  - `App` takes `enableAdvancedLighting` (the skies), `shadowMapSize` and `bouncedLight`, all off when
    omitted, so browser tests stay fast on software GL. `play-page.tsx` turns them on unless the URL has
    `?lighting=basic`, as the end-to-end tests do.
- **Terrain on screen.** (TER §6, §7; TTR §3, §4)
  - `renderer/terrain/terrain-layer.tsx` draws one `terrain:<id>` group per piece in `terrain`
    order, each subscribing to its own piece.
  - Hills (`hill-geometry.ts`) are a heightfield on a 5 mm grid (10 mm past 300 mm wide) over
    the hill's box at facing 0, turned with the piece, using the table top's mat material and
    world-space UVs, so they blend into the mat; overlapping hills draw the higher surface by
    depth testing. A vertical face closes the cut of an edge hill. A steep hill's sides are bare
    rock, and hills carry scatter as flat areas do.
  - `renderer/triumph/hill-crest.tsx` draws `terrain-crest:<id>`, a dark 2 mm strip along
    `hillCrest`, in Triumph! games only. The rules' hills slope up to a crest, but stands need a
    flat top, so the crest is a drawn line.
  - Flat areas and paths (`drape-geometry.ts`, `flat-piece.tsx`) are triangulated footprints
    lifted to `groundHeight + 0.5 + 0.05 × index` mm, so they drape over hills and keep their
    order without z-fighting. Scatter (`scatter-geometry.ts`) is one `InstancedMesh` per item
    model per piece.
  - Whatever hangs over an edge is cut off: `localClippingEnabled`, with four `Plane`s at the
    table's edges from `useEdgePlanes(table)` (`renderer/edge-planes.ts`), shared by every
    terrain and deployment material and moved when the table is resized. Terrain materials set
    `clipShadows`, so what is cut off casts no shadow. (TS §5; BL §3)
  - Models: `model-cache.ts` (`createModelCache(load)`, like `texture-cache.ts`, keyed by kind;
    failed loads stay failed) loads each recipe's parts with `GLTFLoader` (`model-loader.ts`),
    and `model-fit.ts` scales the assembly evenly to fit the footprint. Until a model loads, or
    if it fails, a 30 mm box in the category colour stands in. The loader makes every material
    matte and gives the nature kit's their colours from `NATURE_COLOURS` by material name; the files
    stay as published (BL §5). `App` takes an optional
    `terrainModels` loader, so browser tests pass a fake.
  - Stands sit on the ground: `ground-pose.ts` lifts a stand to `groundHeight` at its centre and
    tilts it to `groundNormal`, subscribing to the hills only. Overlays (selection and terrain
    outlines, the rotate handle, rulers, rings, ghosts and the move line) draw with `depthTest:
    false` and a high `renderOrder`, so hills never hide them.
  - `terrain-highlight.tsx`, `pick-proxy.tsx`, `path-draw-mesh.tsx` (the path being drawn),
    `terrain-label.tsx` (`data-testid="terrain-label"`, the hovered piece's name) and
    `draw-hint.tsx` (`data-testid="draw-hint"`), projected like the unit label.
- **The terrain card on the table.** `renderer/triumph/terrain-card-layer.tsx` draws the current
  card flat (`terrain-card`, with meshes from `terrain-card-meshes.ts`), over the deployment zones
  and under the terrain and the stands. It can't be picked. `terrain-card-store.ts` holds the card
  and whether it is shown: view state in memory only, cleared by `replaceGame`. (TTW §1, §2)
- **Dice on screen.** `dice-tray-mesh.tsx` (`dice-tray`: felt floor and rim) and
  `die-mesh.tsx` (`die:<i>`: a rounded 16 mm cube). `die-face-art.ts` draws each kind's faces
  once into canvas textures in `DIE_COLOURS` (pips, numerals, "Misfire", arrows, "Hit!")
  and gives a failed D6 opacity 0.4. Dice are never picked. (DICE §6)
- **Mapping and names.** Core `(x, y)` maps to Three `(x, 0, −y)`, and facing to
  `rotation.y = −facing·π/1800`. Objects are named for tests: `table`, `stand:<id>`,
  `stand-front:<id>`, `stand-selected:<id>`, `stand-warning:<id>`,
  `stand-swap-target:<id>`, `stand-ghost:<id>`, `rotate-handle`, `wheel-handle:left`,
  `wheel-handle:right`, `wheel-arc`, `move-line`,
  `measure-ruler`, `measure-ring`, `dice-tray`, `die:<i>`, `terrain:<id>`,
  `terrain-pick:<id>`, `terrain-crest:<id>`, `token:<unit ID>:<kind>`, `stand-wounds:<id>`, `stand-focus:<id>`,
  `loose:<id>`, `stand-covered:<id>`, `stand-art:<id>`,
  `terrain-card`, `terrain-card-marker:<n>`, `terrain-card-number:<n>`.
  (WS §3; SOT §6; MEA §4; UAF §7; MOV §4; DICE §6; TER §4, §6; WHL §7; TOK §5–§7; LT §4, §8; TRP §5;
  TTR §3; TTW §1)
- **Shell** (`src/shell/`):
  - `app.tsx` probes WebGL 2 and renders either the message page or the toolbar and view.
  - `toolbar.tsx`: a `role="toolbar"` row of 32 px icon `ToolbarButton`s
    (`toolbar-button.tsx`: a Radix tooltip with the label and the shortcut from
    `logic/shortcut-hints.ts`; a disabled button's tooltip hangs on a wrapping `<span>`) in
    fixed groups: "Game" · "Undo", "Redo" · "Add", "Edit" · "Ruler", "Range", "Terrain" ·
    "Dice", "Tokens" · "Snap" (`snap-toggle.tsx`, SNP §4) · spacer · "Reset view". It fits in one 48 px row from 480 px wide.
    Toggles are `aria-pressed`; accessible names are the labels. A "More" overflow menu and
    text labels were rejected. (TBR §1–§3)
  - Menus own their dialogs' open state, except "Add unit"'s and "Set up battle"'s, which are in
    stores (TSU §2, §3): `GroupDialog`, `TerrainGalleryDialog` and `EditTerrainDialog` take `open` and
    `onOpenChange`, and the
    Rename and Formation dialogs open from the "Edit unit" submenu's state; all render outside
    the menu, since a `DialogTrigger` inside a menu item unmounts with it. (TBR §4)
  - `game-menu.tsx` ("Game"): "New game", "Save game", "Load game…", "Players…"
    (`players-dialog.tsx`, with a pack's factions in `triumph/faction-field.tsx`), in Triumph!
    "Armies…", then the "Table"
    (`table-menu.tsx`: "Setup…" opening `table-setup-dialog.tsx`, in Triumph! "Set up battle…"
    (`triumph/terrain-wizard-dialog.tsx`, with its last steps in `terrain-pieces-step.tsx` and
    `terrain-card-step.tsx`) and "Terrain card…" (`triumph/terrain-card-dialog.tsx`), both drawing
    the card as an inline SVG in the theme's colours (`terrain-card-svg.tsx`), the Mat radio group and the
    "Show deployment" checkbox item), "Units" (`units-menu.tsx`,
    absent when the pack fixes its units) and "Theme" (`theme-menu.tsx`) submenus,
    whose radio groups those files export, then "Home", which calls `App`'s `onHome` (ACC §5). Choosing a different mat dispatches
    `table.set-mat`; the current one dispatches nothing. `game-actions.ts` holds `newGame`,
    `saveGame`, `replaceGame` and `requestReplace`, which opens `discard-dialog.tsx`
    ("Discard unsaved changes?") when the history `isUnsaved`. For "New game" its action opens
    `new-game-dialog.tsx`, whose open state `app.tsx` owns: a "Game" `Select` starting on the
    current pack, and "Create", which starts `newGameFor` that pack and turns "Show deployment"
    on if the game has one. In a pack with terrain cards its "Set up the battle" checkbox, checked at
    first, then opens the wizard. Without an autosave the app starts on a Generic game, with no
    dialog. Replacing the game loads the store, resets the camera, clears the selection, the terrain card and the last player added for, turns measuring `off`
    and, when the pack changes, resets the dice controls. Messages are
    `sonner` toasts. "Undo" and "Redo" are enabled by `useHistory`
    (`renderer/game-store-hooks.ts`). (UR §5; MAT §3; TBR §4; GP §4, §6; PF §7, §8; TTW §1, §2)
  - File I/O is injected: `App` takes optional `files: { download, pick, now }`, defaulting to
    `file-io.ts` (`downloadText` through a `Blob` and a temporary `<a download>`;
    `pickTextFile` through a temporary file input whose `cancel` resolves `null`). Browser
    tests pass fakes. The File System Access API was rejected: Firefox and Safari lack it.
    (UR §6)
  - `add-menu.tsx` ("Add"): "Add unit" (`add-unit-dialog.tsx`, Player in
    `player-field.tsx`, other fields in `unit-form-fields.tsx`, presets in the pack (`logic/packs/`), placement in `add-unit.ts`; for a pack with troop
    types, `triumph/troop-form.tsx`: Troop type (the types, then "Camps"), Stands and "First stand is
    the general", or Width and Depth for a camp, and an `<img>` of the art on the player's colour) and "Add
    terrain" (`terrain-gallery-dialog.tsx`: one `Tabs` tab per theme and a thumbnail tile per
    kind; a model goes straight onto the table at the view's centre, an area asks for an
    outline, a width, a depth and, for hills, a height in `terrain-form-fields.tsx`, or for
    Triumph!'s own fields in a Triumph! game, a coast for an edge and a depth, a path
    for a width, then the player clicks its points). (TER §5; TBR §4; TRP §2, §5; CMP §3; TTR §1; PF §7)
  - `edit-menu.tsx` ("Edit"): the "Clipboard" section ("Cut", "Copy", "Paste", with shortcut
    hints; Cut and Copy need something `copySelection` can copy, Paste a clipboard
    usable in this game's pack,
    and all three are off in measure mode or while a path is drawn), the "Select" section ("Select all", "Deselect all", with
    shortcut hints), "Group" (`group-dialog.tsx`, `group-selected.ts`; for stands of one player), the "Edit unit"
    submenu (`edit-unit-submenu.tsx`: "Rename…" with `rename-unit-dialog.tsx`, the "General"
    checkbox item in a pack with troop types, "Reform…" with
    `reform-dialog.tsx` (Face and Redress), "Remove a casualty", "Remove casualties…" with
    `casualties-dialog.tsx`, and "Ungroup"; `edit-unit.ts`), the "Player" submenu
    (`player-submenu.tsx`, for any number of selected units), in Triumph! "Take off the table"
    (`triumph/take-off-submenu.tsx`), "Edit terrain" (`edit-terrain-dialog.tsx`, `terrain.resize`) and
    "Delete", which deletes the selected pieces in terrain mode and the selected loose
    tokens (`loose.remove`) otherwise. The unit dialogs share
    `logic/unit-form.ts`: `filesRange` bounds Files by the bases, and Files is asked in
    skirmish too. (BOX §7; UAF §7; REG §6; TER §5; TBR §4; RC §3; CP §6; TRP §6; PF §7)
  - Panels overlay the view: `app.tsx` puts `<main aria-label="3D view">` in a `relative` box
    and the panels in an `absolute inset-y-0 right-0` column, so the canvas never resizes.
    `panel-width-rule.ts` (`attachPanelWidthRule`) keeps one of Tokens and Armies open at
    any width, since they share a place. In a window narrower than 960 px it keeps one panel of the three,
    and a resize below it closes Tokens and Armies when Dice is open. (TLI §6) A modal `Sheet` and
    a Radix `Popover` were rejected. (TBR §5)
  - `triumph/deployment-card.tsx`: a `<section aria-label="Deployment">` at the top left of the view,
    under the panels, while `deploymentShown`. It isn't a panel, so it takes no part in
    `panel-width-rule.ts`. "Add camp…" and "Add troops…" open the "Add unit" dialog through its store,
    which gives the focus back to the button; "Place troops…" opens the "Armies" panel at that player
    (TLI §6). A fourth panel (only one fits at 480 px) and toasts were
    rejected. (TSU §3)
  - `dice-panel.tsx`: an `<aside aria-label="Dice">`, 320 px, at the right edge, with the
    counts, target, "Roll", the latest roll, "Reroll failed", "Reroll successes", "Roll
    again", "Look at dice" and the roll log, newest first. It reads `rolls` from the game
    state, so it follows undo, redo and load. `dice-dismiss.ts` (`attachDiceDismiss`) closes
    it on a press on the view (a capture-phase `pointerdown` that the canvas edges never see)
    or on Escape when no menu or dialog is open. (DICE §5; TBR §5, §6)
  - `tokens-panel.tsx`: an `<aside aria-label="Tokens">`, 320 px, left of the Dice panel when
    both are open, with a "Close Tokens" button. It stays open while units are clicked. With
    one unit selected it shows a − / + row per token kind the pack or game has, and a "Wounds" row per stand
    (hovering one sets the store's `focus`); each kind also has "Clear from all units"
    (`tokens.clear`). Below them, "On the table" has an "Add <name>" button per loose kind
    (placed at the view's centre and selected) and, with one loose token selected, its Number
    with − / + buttons. (TOK §7; TBR §5; LT §10)
  - `triumph/armies-panel.tsx`: an `<aside aria-label="Armies">` where the Tokens panel goes, with each
    player's losses, reserve, set aside stands and garrisons, and the buttons on the chosen stands in
    `armies-choice.tsx`. Above them an `<output>`, there even while empty so that screen readers announce it,
    says who meets the victory condition; a card on the table and a toast were rejected. (TCA §5) It opens from the "Game" menu and the "Deployment" card: the toolbar has no room
    left at 480 px. (TLI §6)
  - `triumph/import-list-dialog.tsx`: "Import list…" and its dialog, in the "Players" dialog and the
    wizard's first step. It hands the parsed list to its opener and applies nothing. The opener applies it
    on "Save" or the first "Roll", so "Cancel" still cancels. (TLI §5)
  - The theme is saved in `localStorage["wargaming.theme"]`, and an inline script in
    `index.html` applies it before first paint. Nothing in `renderer/` reads it: the 3D view looks
    the same in both themes, and only the page around it and the HTML labels over it follow it. (BL §6) The units are saved in
    `localStorage["wargaming.units"]` (default inches), read by the bundle. The "Snap"
    toggle is saved in `localStorage["wargaming.snap"]` (`logic/snap-choice.ts`: anything but
    JSON `false` means on), "Show deployment" in `localStorage["wargaming.show-deployment"]`,
    and the clipboard in `localStorage["wargaming.clipboard"]`, so it survives a reload, "New
    game" and "Load game…". `App` takes the `Storage` for the clipboard, as for autosave.
    (WS §4; SOT §7, §7a; MEA §5; SNP §4; TS §7; CP §2)
  - **Autosave is opt-in.** `autosave.ts`: `play-page.tsx` restores, each time `/play` mounts,
    `localStorage["wargaming.game"]` (`storeFromAutosave`; missing → new game, unreadable →
    new game and a message) and passes `autosave: window.localStorage` to `App`, which then
    attaches `attachAutosave`: a synchronous write of the whole history on every store
    notification, warning once if storage is full. Browser tests omit the prop, so they never
    touch the player's autosave. IndexedDB and debounced writes were rejected for now. (UR §7)
- **Shared tables in the app.** (SHT §5–§7) The renderer and the shell use the same `AppStore` at `/play` and at a
  shared table; only the store behind it changes.
  - `logic/shared-game.ts` is the pure model: `confirmed` (the server's history), `pending` (one's own changes) and
    `connection`. What is shown is `confirmed` with the pending changes on top, skipping any that fail. The hash
    is compared with `confirmed`, never with what is shown. A step that doesn't fit loads the whole game again,
    and a second failure in a row makes the page out of date.
  - `shell/shared-store.ts` implements `AppStore` over it. `dispatch` applies at once, and returns `cannot-change`
    while disconnected. One `send` is in flight at a time, and after a reconnection the unanswered changes go again
    with the same IDs. Messages are toasts (`shell/online-table.ts`).
  - `AppStore` has three members for this, which do nothing special at `/play`. `canChange()` stops drags, turns and keys
    and disables "Undo" and "Redo" (`renderer/cannot-change.ts`). `onOthersChanged` reports the entities another
    player's step changed, by reference (`logic/changed-entities.ts`), and ends a drag or turn that holds one
    (`renderer/others-changes.ts`). `savePlayers` refuses a save when the players are no longer the ones shown.
    `onApplied` also fires for others' commands, but not for a confirmation or a step caught up on.
  - `pages/shared-table-page.tsx` asks `lobby.game` first, to send visitors to the game's page, then opens the
    WebSocket (`pages/live-connection.ts`), so other pages don't load it. The store follows again by itself from
    its last step, after 0.5, 1, 2, 4 and then 8 seconds, instead of tRPC's resubscribing.
  - `App`'s `online` prop hides "New game" and "Load game…", adds "Game page" (`logic/game-menu-items.ts`), and
    shows the players (`players-list.tsx`, bottom left) and the connection's message (`connection-status.tsx`).
    There is no `autosave`.
- **Test bridge.** `window.__wargaming` (`shell/test-bridge.ts`) is in every build and exposes
  `getState`, `setGame` (a fresh history at step 0, never unsaved), `getCamera`, `setCamera`,
  `getSelection` (the tagged units, stands or loose selection), `getShownSelection` (with a box's
  preview), `getSelectionBox` (`{ corner, pointer }` in CSS px, or null), `getMeasurement`, `getMoveFeedback`,
  `getHistory` (`{ commands, step, saved }`), `commandCount`, `lastCommandType`,
  `getDicePoses` (each die's pose and opacity), `getDiceControls`, `getTerrainMode`,
  `getTerrainSelection`, `getPathDraw`, `getGroundHeight(x, y)` and `getTokenDiscs` (each
  disc's unit, kind, table position and shown count), `getLooseDiscs` (each loose disc's ID,
  kind, position, diameter, shown number and pose), `getClipboard` (the stored paste or null). The random source is
  deliberately not settable through it. (WS §4; SOT §8; MEA §7; UAF §5; MOV §5; UR §8; BOX §6;
  DICE §8; TER §8; TOK §9; LT §11; CP §7)

## Server (`packages/server`)

Hono on Node. `createApp` serves the SPA with a fallback, `/api/health`, Better Auth and tRPC. It takes its
dependencies (`db`, `auth`, …) as arguments, so tests use an in-memory database and collect emails.

Static assets live in `packages/app/public/`, which Vite copies into `dist/`: the seven mat
textures in `mats/` (1024 × 1024 CC0 JPEGs from ambientCG, each under 1 MB, sources in
`mats/LICENSE.md`; a unit test checks every mat has its file and licence line) (MAT §2), and
in `terrain/` the CC0 GLB models by pack under `models/` (KayKit, Kenney, Quaternius; 8 MB
budget) and one 128 × 128 thumbnail per kind under `thumbs/`, made by
`yarn workspace @wargaming/app thumbnails` (Playwright over `/play?thumbnail=<kind>`, in the game's light), with
`terrain/LICENSE.md`; unit tests check the budget, a licence line per file and a thumbnail
per kind. (TER §7) `triumph/` holds the troop art, one WebP per type and one for its general
(52 files, 1.5 MB budget), cropped from the MIT-licensed Triumph! mod for Tabletop Simulator,
with its credits in `triumph/LICENSE.md`; a unit test checks the files, their proportions, the
budget and the licence. One atlas was rejected: about 80 MB of video memory, and over some
devices' texture limit. (TRP §4) `triumph/camps/` holds one near-square WebP per kind of camp
(200 kB budget) from the same mod, under the same licence file and with a like test. (CMP §4)

- **Settings.** `config.ts` is the only reader of `process.env`; `.env.example` lists every variable. A production
  server doesn't start without `BETTER_AUTH_URL` and a `BETTER_AUTH_SECRET` of 32 characters or more; elsewhere both
  default. `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are optional: Google sign-in is on only with both, and
  `main.ts` warns when one is missing. Our own routes answer through `jsonResponse` and the codec. (ACC §6; GSI §6)
- **Database.** `db/client.ts` opens the SQLite file at `DATABASE_URL` (WAL, `foreign_keys`) with better-sqlite3 in
  Kysely, and `schema.ts` types the tables. `migrator.ts` lists the migrations (`migrations/001-accounts.ts`, …) by hand and
  runs each `up` and each `down` in its own transaction, since Kysely doesn't undo a failed one on SQLite. Shipped
  migrations are never edited. Every migration has a `down` (`NamedMigration` requires it), which restores exactly the
  schema from before its `up`; only `yarn migrate:down` (`scripts/migrate-down.ts`) runs one, undoing the last applied
  migration, and the server never does. `main.ts` migrates, then listens. `users.username` is `COLLATE NOCASE UNIQUE`:
  the index, not a check beforehand, decides who gets a name. `games` and `gamePlayers` (`002-games.ts`) hold the
  online games; a game without a name gets its first player's when it is read, so no username is copied. `gameTables`
  and `gameSteps` (`003-game-tables.ts`) hold their tables and logs. A unique index on `accounts (providerId, accountId)`
  (`004-google-accounts.ts`) keeps two answers at once from storing a Google account twice. `node:sqlite` and Postgres
  were rejected. (ACC §1; LOB §1; SHT §3; GSI §2)
- **Sign-in.** `auth/auth.ts` mounts Better Auth at `/api/auth/*` on our own tables: confirmed addresses only,
  400-day sessions renewed daily, and a password reset ends every session. `users.name` is always `""`; the
  username is our own column, set only through our API. Requests don't wait for their emails
  (`background-tasks.ts`), so their duration doesn't tell whether an address has an account. (ACC §2)
- **Google sign-in.** `auth/google.ts` holds the options `auth.ts` spreads in when Google is configured, and switches
  off every Better Auth default the specs don't allow. Google connects to the account with its address; if that
  was never confirmed, a hook removes its password first. Addresses Google hasn't verified are refused for new
  connections. Hooks on create and update blank the tokens and scopes, and no name or picture is kept. `/unlink-account`
  is off, since it refuses sessions over a day old: `account/sign-in-methods.ts` disconnects instead, and refuses without a
  password. Better Auth's generic OAuth plugin, One Tap and `freshAge: 0` were rejected. (GSI §1, §3)
- **Limits.** `auth/limits.ts`, on in production only and in memory, so they restart with the server. Better Auth's
  limiter does the per-IP rules through `customRules` (starting a Google sign-in has its own, GSI §5), on a
  rate-limiter-flexible store of each server's own;
  rate-limiter-flexible counts requests per address and the daily total of confirmation emails.
  `auth/auth-request.ts` gives Better Auth the connection's address in a header of ours, unless
  `IP_ADDRESS_HEADERS` names the proxy's, and counts each request for emails against its address; over that limit a
  sign-up goes on but sends nothing. (ACC §2)
- **Lobby.** (LOB §2, §5) `lobby/lobby.ts` creates, lists, shows, joins and leaves games. Each change counts and writes
  in one transaction, and SQLite runs those one after another, so a seat can't be taken twice.
  - `lobby/admission.ts` checks a game's password before that transaction, since scrypt would hold up other requests.
    `lobby/guesses.ts` allows 5 wrong ones in 15 minutes per player and game, in production only and in memory; the
    guess is counted before comparing and given back if right.
  - Deleting an account leaves its games first, in the same transaction: the cascade alone would leave empty games.
  - `lobby/clean-up.ts` deletes, at the start of every hour (UTC, `node-cron`), the games whose `aloneSince` is 7 days
    old, or 90 if their table was ever changed (`gameTables.seq > 0`). `main.ts` starts it after migrating and stops it before closing. `setInterval` and a cron in the homelab
    were rejected.
- **Shared tables.** `table/` (SHT §3–§5) One process holds the live games in memory.
  - `live-games.ts` loads a game for its first follower and drops it after its last. Each game has a queue, so its
    changes run one at a time: check the seat, look the change's ID up, `applyChange`, store, and only then send.
    Joining, leaving, deleting an account and the clean-up call `playersChanged` after their transaction, which
    updates who is shown and closes the connections of whoever left. Every follower is checked again once a minute.
  - `table-store.ts` is its database. One transaction adds the step to `gameSteps` and updates the current `state` in
    `gameTables`. Opening a game replays the log from `baseState` and compares the hash. If they differ, or a step
    can't be read, the kept state becomes the new base, with nothing to undo before it, and one line is logged. So a
    change of `GameStateSchema` has to keep reading old states. Versioned commands, a state with every step and
    snapshots were rejected. `new-table.ts` makes the first state when a table is first opened.
  - `live-socket.ts` serves tRPC over a WebSocket (`ws`) at `/api/live`, on Hono's port. It checks `Origin` on the
    `upgrade` itself, closes a connection that sends over 1 MB, and pings every 10 seconds, giving up 5 seconds after
    an unanswered one. `main.ts` closes the sockets before the server on SIGTERM.
  - The `table` router is refused over HTTP. `follow` is a subscription: the whole game, or the steps after
    `lastEventId`, then each step and the players as they change. `send` answers for each change, `accepted` with its
    `seq` or `refused` with why. A dropped socket makes a mutation fail even if the server applied it, which is why
    changes have IDs.
  - Server-sent events with posts, `@hono/node-server`'s `upgradeWebSocket` and Socket.IO were rejected.
- **API.** `trpc/router.ts` has the `account` router (`setUsername`, `delete`, `signInOptions`, `signInMethods`,
  `disconnectGoogle`) and the `lobby` router (`list`, `game`,
  `create`, `join`, `leave`), whose `playerProcedure` needs a session and a username. A join answers with a result, not
  an error, and only a game's players are sent its invite. The router imports nothing from Node, since `app` imports
  its type; hashing and the guess limiter come in through `TrpcContext`. `trpc/handler.ts` reads the
  session with `disableRefresh`: it couldn't send the new cookie. The schemas that the forms and the server share are
  in `core/src/model/username.ts` and `lobby.ts`. A middleware on `/api/*` answers 403
  to a request other than GET and HEAD from another origin. gRPC was rejected. (ACC §3; LOB §3; GSI §3)
- **Email.** A `SendEmail` returns a result and never throws. With `RESEND_API_KEY` and `EMAIL_FROM` it posts to
  Resend over `fetch` (10-second timeout, no SDK); otherwise it prints each email. `templates.ts` builds the subject,
  HTML and text over one `layout`. React Email was rejected: Node can't run its JSX without a build. (ACC §4)
- **Running it.** `yarn dev` (`scripts/dev.ts`) runs the server under `node --watch` beside Vite, which proxies
  `/api`, WebSockets included, so the browser sees one origin. `yarn seed` (`scripts/seed.ts`, which the server never imports) migrates the
  same database and restores two confirmed accounts, hashing with Better Auth's `hashPassword`; it refuses
  `NODE_ENV=production`. One Docker image (`node:24-slim`, two stages) runs `packages/server/src/main.ts`, deployed to
  the homelab, with the database in the `/data` volume. (WS §5, §6; ACC §6)

## Releases (`.github/`)

Every push to `main` that passes CI goes live at https://wargaming.saltares.dev. (HR)

- **`workflows/release.yml`** runs on `workflow_run` of CI and releases only after a successful
  `push`, so a fork's pull request never reaches the secrets. It checks out and labels
  `workflow_run.head_sha`, the commit CI tested; `github.sha` would be the newest one. Releases queue
  in one group and are never cancelled; GitHub keeps only the newest waiting one. A push whose CI run
  is cancelled by a newer push isn't released itself: the newer one carries it. (HR §1)
- **`publish`** pushes `ghcr.io/dsaltares/wargaming-simulator` (`linux/amd64`), tagged `main` and
  `sha-<commit>`, with the commit in the label `org.opencontainers.image.revision`. (HR §2)
- **`deploy`**, in the `production` environment, pipes `deploy/deploy.sh` to the host over SSH through
  Cloudflare Access. The script pulls the one service, restarts it, waits up to 120 seconds for the
  image's `HEALTHCHECK`, then compares the running container's label with the commit. It arrives on
  standard input, so all of it is in functions called on the last line and Docker reads `/dev/null`.
  `server/test/release.test.ts` runs it with a fake `docker`, so it keeps to Bash 3.2. (HR §3, §5)
- The container, its settings, the tunnel and the backups are in the private `dsaltares/homelab`
  repository. (HR §4) No copy of the database is made before a release. (HR, "Risks")

## Testing

| Layer | Proves | Where |
|---|---|---|
| Unit (vitest, Node) | nearly every scenario: core, and all of `app/src/logic/` | `core/test`, `app/test/unit` |
| Browser integration (vitest browser mode, Chromium) | wiring only a browser shows: edges, rendering, cursors, toolbar, theme | `app/test/browser` |
| Pixels (vitest browser mode, Chromium) | what only a drawn pixel shows: soft light, bounced light, sky colours | `app/test/browser/**/*.pixels.test.ts(x)` |
| Engine smoke (Chromium, Firefox, WebKit) | `shell.browsers#engines`, the trig margin in each engine | `app/test/browser/engines.test.tsx` |
| Server and e2e (Node + Playwright) | the server, and the production build at 1280 × 800 | `server/test`, `server/test/e2e` |

- The lowest layer that can observe a scenario proves it. Time is injected (`update(dt)`), so
  timed scenarios step frames and never sleep. Assertions read state and named Three objects,
  never pixels, except in the `pixels` project. (WS §3, §7; BL)
- Browser tests don't rasterise (`no-drawing.ts`): scenes mount, compile shaders and run frames,
  but draw calls are skipped and `readPixels` throws. Software WebGL draws in one GPU process
  that every test page shares, which made it most of the suite's time.
- Most `account.*` and `lobby.*` scenarios run against `createApp` with an in-memory database, collected emails and a
  fake clock (`server/test/support/`). Tests that start the server give it a temporary `DATABASE_URL`, never `.data/`.
  (ACC §7; LOB §7)
- The shared history has a seeded random test in core (`shared-table-simulation.test.ts`): three simulated browsers
  send changes with delays, drops and resends, and all end with the same hash. The seed is in the test's name. Most
  `online.*` scenarios run in `server/test/table` with real WebSockets on a free port, with the times of pings and
  checks passed in. Browser tests give the page a fake connection (`open-table-context.tsx`), and one e2e flow
  plays with two browser contexts and a server of its own. (SHT §8)
- No test reaches Google. `server/test/support/fake-google.ts` replaces `fetch` for Google's token address; the e2e
  server preloads it with `node --import`, and Playwright answers `accounts.google.com` with a page of links
  (`server/test/e2e/google-page.ts`). (GSI §7)
- Browser tests reach toolbar menu items through `app/test/browser/toolbar.ts`
  (`openToolbarMenu`, `chooseToolbarItem(screen, "Edit", "Group")`). (TBR)
- Browser tests are far slower than unit tests. `factory check code` allows a
  requirement one browser test of scenarios that unit tests prove; `browserRepeats` in
  `factory.config.json` names those that need more.
- Coverage gate: 95% lines and functions, 90% branches in each of `core/src` and `app/src/logic`
  (`factory check coverage`). Code counts as tested when any run reaches it: unit, the server's or
  the app's browser tests. The `e2e` and `engines` runs aren't measured. (WS §7)
- CI gives each kind of test a machine: `unit`, `integration` (the server), `e2e` (with the engine
  smoke) and `browser`. The `test` check passes when they all did and their coverage,
  added up, meets the gate.

## Run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
yarn start                                      # production build at http://localhost:8080
yarn seed                                       # ana@example.com and bo@example.com, password1234
```
