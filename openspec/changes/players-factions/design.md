# Design

## Context

Builds on `docs/architecture.md`: optional fields that are **absent, never `undefined`**, the game's
pack, and the `triumph/` folders. Today a unit has no owner and every base has one colour.

## Goals / Non-Goals

**Goals:**
- Every unit has an owner in core, so turns, online play and an AI can use it later.
- Old files, autosaves, clipboards and the exact JSON in existing scenarios stay valid.
- The army data lives in one reviewed file, holding only what may be public.

**Non-Goals:**
- Deciding who may issue a command.
- An army builder.

## Decisions

### 1. Players are seats (`player.state`, `player.default`, `player.unit`)

- `core/src/model/players.ts`: `PLAYER_COLOURS` (the eight IDs), `PlayerSchema`, `PlayersSchema` (1–8,
  with a `superRefine` for repeated seats, names and colours), `DEFAULT_PLAYERS`, `playersOf(state)`,
  `playerOfUnit(state, unit)`, and `withPlayers` and `withPlayer`, which delete the key for the default
  list and for seat 1.
- `GameStateSchema` gets `players` before `game`, `UnitSchema` gets `player` after `tokens`, and the
  state's `superRefine` checks that each unit's seat is taken.
- The state's `players` also refuses the default list, so equal states keep one encoding
  (`state.canonical`). `players.set` takes the plain `PlayersSchema`.
- A seat is a small number and not a 21-character ID, because the default players must be the same in
  every old file without storing or generating anything. Later, an online client claims a seat.
- *Alternatives:* random IDs (rejected: decoding an old file would have to invent them, and core has no
  randomness); always writing `players` and `player` (rejected: changes every stored text for nothing);
  the colour as the identity (rejected: recolouring would touch every unit); an owner per stand
  (rejected: stands already belong to units); a "no player" state (rejected by the user).

### 2. Two commands (`player.commands`, `player.set`, `player.set-units`)

- `commands/players-set.ts` and `commands/units-set-player.ts`. One command for the whole list makes a
  dialog's "Save" one undo step, and lets names and colours be swapped without an invalid state between.
- Core knows the limits 1 to 8 only. The pack's limits are checked by the dialog, as packs live in the
  app.
- `unit-add.ts` gets the `player-not-found` check, which `table.paste` inherits. `unit-group.ts` omits
  `player` from its args, as it does `tokens`, and takes it from the stands' units. `unit-ungroup.ts`
  copies it. Every other command spreads the unit already.
- *Alternatives:* `player.add`, `player.rename`, `player.recolour` and `player.remove` (rejected: many
  steps for one dialog, and swapping two colours needs a third).

### 3. One general (`troop.one-general`, `troop.transfer-general`, `troop.paste-general`)

- `core/src/triumph/generals.ts`: `withOnlyGeneral(state, seat, standId)`, used by `stand.set-general`
  and `unit.add`, and `withArrivingGenerals`, used by `units.set-player`.
- In core the newest general wins. A paste must behave the other way round, so the shell's
  `pasteClipboard` removes `general` from the copies before dispatching. **Don't put this in
  `pastePlan`:** "Add unit" in Triumph! also runs through it, and there the new general must win.
- `GameStateSchema` doesn't check the number of generals, so old files load. Replaying an old file that
  named two generals leaves only the later one.
- *Alternative:* refusing a second general (rejected by the user).

### 4. The army lists (`faction.lists`, `faction.state`)

- Move this change's `army-lists.json` to `core/src/triumph/army-lists.json` as it is (let `yarn format`
  lay it out). `core/src/triumph/army-lists.ts` imports it with `with { type: "json" }`, parses it once
  with a strict zod schema, and exports `ARMY_LISTS` and `armyList(id)`. `FactionSchema` is a string
  refined to a known ID.
- The file was made from `data/snapshot/armyLists.json` of the private
  `dsaltares/triumph-army-builder-data` at `3c66815`: 656 lists in `sortId` order. It keeps the ID
  (`listId` + `sublistId`), name, years, ratings, topographies and their notes, with spaces tidied.
  Nothing else may be copied from that repository. Implementers need no access to it.
- It's in core because a stored ID must be checked on decoding, as troop types are.
- *Alternatives:* fetching it at runtime (rejected: a loading state, and decoding would be async); only a
  pattern for the ID in core (rejected: a wrong ID would load and show nothing); a private content pack
  (rejected by the user for these fields).

### 5. The pack (`pack.data`, `player.limits`)

- `PackSchema` gains `players: { min, max }`, whole numbers from 1 to 8 with `min` at most `max`, and
  `factions: boolean`. Generic is `{ min: 1, max: 8 }` and `false`; Triumph! is `{ min: 2, max: 2 }` and
  `true`. Components read these and never test for `"triumph"`.

### 6. Colours (`player.colours`, `player.base-colour`, `player.marker`)

- `logic/player-colours.ts`: `PLAYER_COLOUR_CATALOG`, a `Record<PlayerColour, { name, value }>`. Red and
  blue are `SIDE_COLOURS`' values, so the default players match deployment zones A and B.
- `stand-mesh.tsx` gets the colour from a `usePlayerColour(store, standId)` hook that returns a string,
  so a stand renders again only when its own colour changes. `STAND_FRONT_COLOUR` becomes `#f4f1e8`.
  `STAND_COLOUR` stays for ghosts. Each colour's contrast with the marker is between 3.5 and 5.5.
- *Alternatives:* a coloured rim on a grey base (rejected by the user); white or black players (rejected:
  white hides the marker, black hides the troop art's ink).

### 7. The dialog and the menus (`player.dialog`, `player.menu`, `player.add-field`)

- `logic/players-form.ts`: the pure form model (`initialForm`, `reduceForm` for add, remove, name, colour
  swap and faction, `nameErrors`, and `playersCommand`, which returns `null` when nothing changed), like
  `table-setup-form.ts`. `shell/players-dialog.tsx` draws it.
- `shell/player-submenu.tsx` sits in the "Edit" menu's "Unit" section and not in "Edit unit", because
  "Edit unit" works on one unit and an old game needs its units handed over many at a time.
- The last player chosen in "Add unit" is view state: a small store beside the others, cleared wherever
  the whole game is replaced. `unit-form.ts` and `triumph/troop-form.ts` each gain a `player` seat.
- Nothing is added to the toolbar, which is full at 480 px (`shell.toolbar-narrow`).

### 8. The faction list (`faction.field`, `faction.search`, `faction.label`, `faction.summary`)

- shadcn/ui's `popover` (from `radix-ui`, already used) and `command`, vendored in `components/ui/`. The
  latter adds one dependency, `cmdk` 1.1.1 (MIT, supports React 19), which brings the keyboard and screen
  reader behaviour of a combobox. Its own fuzzy filter is off (`shouldFilter={false}`).
- `logic/triumph/factions.ts`: `searchLists(text)`, comparing names after `normalize("NFD")` without
  combining marks and in lower case, `listLabel(list)` and `listSummary(list)`.
- The faction parts of the dialog are in `shell/triumph/faction-field.tsx`.
- *Alternatives:* `Select` (rejected: 656 items without a search); `<datalist>` (rejected: browsers
  differ in matching and look, and it accepts any text).

## Risks / Trade-offs

- **Every unit of an old game becomes Player 1's,** both armies alike. → Box-select an
  army, then use "Player" in the "Edit" menu.
- **Existing tests expect grey bases, a red marker and labels without a player.** → The change to each is
  in the modified scenarios.
- **An older build refuses a file with players.** → As for troops: only a stale tab can hit this.
- **The army data is copied and will age.** → A fresh file from the same rules replaces it. IDs must not
  be dropped, or games naming them stop loading.
- **`triumph-terrain-wizard` (PR 472) says "Player A" and "Player B".** → It keeps asking for ratings, now
  shown by the "Players" dialog. `triumph-setup` joins the two. No requirement is changed by both.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". Choose Game › Players…, name the first player,
open Faction, type "alexandrian", pick the list and see its ratings, then "Save". Choose Add › Add unit,
set Player to "Player 2" and add 4 Spear: their bases are blue, and hovering one reads "Spear — Player
2". Select two of them and choose Edit › Player › your first player: they turn red. Undo steps back
through all of it. In a Generic game, the same dialog adds up to eight players.
