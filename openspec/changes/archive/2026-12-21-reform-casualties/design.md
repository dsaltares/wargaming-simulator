# Design

## Context

See proposal.md for the why. This builds on `docs/architecture.md`:

- `unit.formation` (`commands/unit-formation.ts`) sets a formation. Into close order it keeps
  the first stand and lays the rest out from it through `placeNewUnit` (`laidOutInCloseOrder`).
  Into skirmish with `stagger`, it calls `staggeredLayout` at `unitCentre` and `unitFacing`.
  Its checks are `formationError` and `baseMisfit` in `unit-checks.ts`.
- `model/formation.ts` derives everything from `standIds`, `files` and the first stand. Its
  private `packedBlocks`, `slotZero`, `offsetFrom` and `coveredSpan` give P₀, block centres
  and the covered rectangle. `unitCentre` is the covered rectangle's centre.
- `stands.remove` already refills a regiment from the rear and removes an emptied unit. The
  selection store prunes stands and units that leave the game.
- The "Edit unit" submenu (`edit-unit-submenu.tsx`, `edit-unit.ts`) owns the Rename and
  Formation dialogs' open state. `formation-dialog.tsx` uses `logic/unit-form.ts`'s formation
  form, which returns `{ formation, stagger? }`.
- `stand-keys-edge.ts` handles Q/E by `event.code` (`logic/turn-keys.ts`) and Delete. It is
  gated by `enabled()` (measure and terrain mode), `key-owners.ts` and `busy()`.

## Goals / Non-Goals

**Goals:** a reform is one command and one history step, computed only in core, so the
result is the same in every engine. Casualties reuse `stands.remove`, so refilling, undo,
redo, save and load need nothing new. Old games replay unchanged.

**Non-Goals:** a reform preview, and changing `unit.formation` in any way.

## Decisions

### 1. A new command, `unit.reform { unitId, formation, face, stagger? }` (`state.reform`)

`commands/unit-reform.ts` exports `UnitReformSchema`, with `args` in the order `unitId`,
`formation`, `face`, `stagger` (canonical encoding follows that order,
`state.unit-commands#reform-json`). `face` is `FaceSchema = z.enum(["front", "right", "back",
"left"])`, and `FACE_TURNS` (a `Record<Face, number>`: 0, 900, 1800, 2700) turns it into
tenths, both in `model/unit.ts`. `stagger` reuses `unit.formation`'s schema (1–100). Add the
command to the union and `apply-command.ts`.

`apply` runs the same checks as `unit.formation`: `formationError`, then `stagger` with close
order, then `baseMisfit`. It adds one more: a `face` other than `front` into skirmish without
`stagger` is `invalid-formation` (`state.reform-errors`). Then:

- **Close order:** the new `closeOrderLayoutAbout(centre, facing, members, files)` in
  `model/formation.ts`. It packs the blocks (`packedBlocks`) and takes the covered rectangle
  (`coveredSpan`). It puts P₀ at `centre − ((n − 1)·w/2·R − (r − 1)·d/2·F)`, not rounded,
  places the first block's centre from P₀ rounded to 0.1 mm, and lays the rest out with
  `closeOrderLayout`, exactly as `relayFromSlot0` does from a stored P₀ (`state.relayout`).
  Stands take the new facing first, so `slotSize` and the spans see the turned stands.
- **Skirmish with `stagger`:** `staggeredLayout(members, stagger, chain, facing + turn,
  unitCentre(...))`, as `unit.formation` already does but with the turned facing
  (`state.reform-skirmish`).
- **Skirmish without `stagger`:** only the formation changes.
- Then `placeNewUnit` (`state.placement`). Its `laidOutInCloseOrder` re-lays from the first
  stand, which is a no-op here, so the nudge search is unchanged.

The centre is computed from the state **before** the reform (`unitCentre` of the old
formation), then the new layout is centred on it. The scratch run behind the spec's numbers
did exactly this with the existing functions. Every scenario in `state.reform` came from it.

Alternatives rejected:
- **An `about: "centre"` and a `face` argument on `unit.formation`.** Its JSON and meaning are
  in saved games, and two anchors in one command doubles its branches. A new command keeps
  old histories replaying byte for byte.
- **The app composing `unit.formation` + `units.turn` + `units.move`.** That is three history
  steps, and the turn can stop early at contact, leaving the unit facing something between the
  four quarters.
- **`turn` as an integer.** Only four values are legal; an enum makes the illegal ones fail at
  decoding and reads plainly in the history.

### 2. Casualties are `stands.remove` (`unit.casualty`, `unit.casualties-dialog`)

`logic/casualties.ts` (pure) holds `casualtyIds(unit, count)`: the last `count` IDs of
`standIds`, in order. It also holds `casualtyForKey(code, selection, state)`, which returns a
`stands.remove` for `KeyX` when the selection is exactly one unit, and null otherwise. A
casualties form, `casualtiesForm(text, standCount)`, returns `{ error, count }` with the
message "Enter a whole number from 1 to S.".

No new command. `stands.remove` already does the refill and the unit removal, and the
history then names the stands that went. A `unit.casualties { unitId, count }` command was
rejected: it would duplicate `stands.remove`'s checks and refill for no gain in behaviour.

The unit stays selected because the selection store prunes only what left. Unlike
`delete.selected`, the action never calls the selection's clear.

### 3. App wiring

- `formation-dialog.tsx` becomes `reform-dialog.tsx` ("Reform", button "Reform"). The
  formation form in `logic/unit-form.ts` gains `face` and `redress` fields. Its result
  becomes `{ formation, face, stagger? }`: `stagger` is Files from close order into
  skirmish, and Files for a skirmish unit with `redress` ticked. Unticking `redress` forces
  `face` to `front` (`unit.redress`). Face is a `radio-group` (already vendored) and Redress a
  shadcn `checkbox`, vendored into `src/components/ui/`. It comes from the `radix-ui` package
  that is already a dependency. A native `<input type="checkbox">` was rejected because it
  wouldn't match the themed controls next to it.
- `edit-unit-submenu.tsx` lists "Rename…", "Reform…", "Remove a casualty", "Remove
  casualties…", "Ungroup". "Remove a casualty" dispatches directly and shows the hint from
  `shortcut-hints.ts`, which gains `remove-casualty: X` on both platforms. The new
  `casualties-dialog.tsx` is owned by the submenu like the other dialogs (TBR §4).
- `stand-keys-edge.ts` calls `casualtyForKey` beside `turnForKey`, under the same `enabled()`,
  key-owner and `busy()` gates. The physical key (`event.code`) is used, as for Q/E.

### 4. Tests

- Core unit tests prove `state.reform*`, `state.unit-commands#reform-json` and
  `state.placement` with the reform. The unit test for `unit.formation` is untouched.
- App unit tests prove the form logic (`unit.redress` defaults, Face forced to Front) and
  `casualtyIds`, `casualtyForKey` and `casualtiesForm`.
- Browser tests prove the dialogs, menu items and the X key (`unit.formation-dialog`,
  `unit.reform-face`, `unit.redress`, `unit.casualty`, `unit.casualties-dialog`,
  `unit.edit-menu`, `shell.toolbar-menus#edit`). Existing browser tests that choose
  "Formation…" move to "Reform…" with the same scenario IDs.

### 5. What `docs/architecture.md` gains at archive

The `unit-reform` command module, `FaceSchema` and `FACE_TURNS` in `model/unit.ts`, and
`closeOrderLayoutAbout` in `model/formation.ts`. On the app side, `logic/casualties.ts`,
`reform-dialog.tsx` replacing `formation-dialog.tsx`, and `casualties-dialog.tsx`.

## Risks / Trade-offs

- [A reform can land on a neighbour and be nudged several mm aside] → That is the existing
  `state.placement` rule that grouping and formation changes already follow. `unit.no-room`
  covers the case with no room at all.
- [Skirmish stands of mixed facings get one facing after a redress] → Intended: the unit's
  facing is its first stand's, and a redress lines everyone up.
- [Removing "the last" stands may not be the casualties a game wants for a mixed regiment]
  → Alt-click + Delete still removes any chosen stand. Pack-specific removal order comes with
  game packs.
- [In-flight `loose-tokens` adds a token selection kind] → "exactly one unit selected" means
  a units selection with one ID, so token selections disable the items and the key. No
  requirement is modified by both changes, so they can archive in either order.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Select the starting unit, open Add → Add unit and add a 10-stand close-order regiment. Then
Edit → Edit unit → Reform…, set Files 3 and Face "Right": the block faces east about the same
centre. Press X twice and the rear stands go. Choose "Remove casualties…" and remove 3. Undo
steps back through each.
