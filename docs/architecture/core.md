# Core (`packages/core`)

What you can't see from one file: constraints, traps and where the decisions are. Names after
"Designs" are changes in `openspec/changes/archive/*-<name>/design.md`, which also hold the
alternatives that were rejected.

## State and commands

Designs: table-walking-skeleton, stands-on-the-table, copy-paste, table-setup.

- A command carries intent, and everything random or new: IDs, names, dice, times. `apply` never
  makes them. An adding command checks its new IDs against `idsInUse(state)`, the one list.
- One command is one undo step. When an action changes several things, give it one command that
  does them all (`table.paste`, `terrain.set`), not several dispatches.
- An optional field of the state is absent, never `undefined`, when it is empty or the default.
  Change it through its helper (`withToken`, `withPlayers`, `withDeployment`, …), which deletes the
  key. Otherwise equal states encode differently, and the hashes of a shared table differ.
- Key order in a schema is the order in files and hashes. Add new fields without moving old ones.
- Commands copy stands and units with spreads, so new optional fields ride along. Grouping,
  ungrouping and refilling build units anew: decide there what becomes of the field.
- Setting a value to what it already is succeeds with an equal state. It isn't an error.
- Limits only a command needs, such as table sizes, go in the command's schema, not the state's:
  a stricter state would stop old files loading.
- Core applies every command in any game and checks only that catalogue IDs exist. What a game
  allows is up to its pack, in the app.

## Geometry

Designs: stands-on-the-table, tenth-mm-positions, measuring, units-and-formations, wheeling,
block-moves, contact-snapping, terrain.

- Lengths are whole mm and facings tenths of a degree. Stand positions are on a 0.1 mm grid
  (`roundPosition`); terrain and loose tokens are on whole mm (`roundMm`). Both turn `-0` into 0.
- Sine and cosine come only from `model/trig.ts`. Lint bans the inexact `Math` functions.
- Commands and previews call the same functions (`moveGroup`, `wheelUnits`, `findSnap`, …). Put
  clamping, snapping and stepping back there, never in the app, or the preview and the result
  drift apart.
- Close-order positions are derived from the order of the stands, `files` and the first stand
  (`model/formation.ts`). Slots aren't stored, and only the first stand's position is free.
- Stands in one close-order unit may overlap by under 0.1 mm from rounding. Use `blocks`, not a
  bare overlap test, to ask whether two stands collide.
- Everything is flat. `groundHeight` is for drawing only and never affects a distance or a move.
- A piece belongs to a table edge if `hasFlatSide` says so. Nothing on the piece stores it.

## History

Designs: undo-redo, shared-table.

- Undo goes back to a kept earlier state, so unchanged parts stay the same objects. Components
  and `logic/changed-entities.ts` in the app compare by reference and rely on it.
- Files and the server's log hold commands and replay them. Changing what an existing command does
  changes old games: keep the old command working as it did and add a new one, or a new argument.

### The shared history

- `shared/` has the rules of a shared table's one history, as pure functions that the server and
  the browsers both run. An undo or redo names its target, so a late one can't undo another change.
- `players.set` also carries the hash of the players its sender saw, since it replaces them all.
- `hashState` finds mistakes and differences between versions. It is no defence against attacks.

## Dice

Designs: dice.

- The command carries the drawn faces. Its `seed` only drives the tumble on screen and isn't
  stored. Rolls are ordinary history, so undo takes them back.
- Make random choices with `dice-draw.ts`, from a source passed in: a plain `%` would be biased. It
  runs before the command exists, never inside `apply`.

## Players

Designs: players-factions.

- A player is a seat from 1 to 8, which owns units. The default players, and seat 1 on a unit, are
  written as an absent field, and decoding refuses them written out.

## Triumph!

Designs: triumph-troops, triumph-camps, triumph-setup, triumph-list-import, triumph-casualties.

- Every stand in `stands` is on the table, and all geometry relies on that. Stands off the table
  are in `armies`, with the same IDs.
- `applyCommand` sends a garrison back to the reserve when its camp goes. A new command that can
  take a camp away must be added to `CAMP_TAKERS` in `apply-command.ts`.
- A player has one general, and the newest wins. Commands keep this; the schema doesn't check it,
  so that old files load.
- Worth is in half points, because stored numbers are whole. Losses and the victor are worked
  out from the state, never stored.
- `battle` names sides `a` (far) and `b` (near), not seats.
- The army lists leave out everything else from their source, which is private.
