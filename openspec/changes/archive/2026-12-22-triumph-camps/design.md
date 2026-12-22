# Design

## Context

Builds on `docs/architecture.md`, mainly **Triumph! troops** and **Troop art on screen**. A camp is
a stand like any other, so moving, contact snapping, overlap, undo, the clipboard and files need no
change. What is new is a field that says "this is a camp", a form with a size, and square art on an
oblong base.

## Goals / Non-Goals

**Goals:**
- Everything only Triumph! uses is in the existing `triumph/` folders. Shared files keep only hooks.
- One path each for adding (`table.paste`), loading art and drawing it, shared with the troops.

**Non-Goals:**
- A general idea of "special stands" for other games.

## Decisions

### 1. `camp` is its own field on the stand (`camp.state`, `camp.follow`)

- `core/src/triumph/camp.ts`: `CAMP_KIND_IDS`, `CampSchema = z.enum(CAMP_KIND_IDS)` and `CampKindId`.
- `StandSchema` gains `camp: CampSchema.optional()` after `troop`, and a check that refuses both
  with the path `["camp"]`. The check is on `StandSchema`, so commands that carry stands have it too.
- Commands spread the stands they change, so no command changes. `stand.set-general` already
  answers `no-troop`, and the "General" item is already disabled for a stand without a `troop`.
- *Alternatives:* a 27th troop type (rejected: a camp has no fixed base and can't be the general, so
  every use of a troop type would need an exception, and army lists would have to skip it); a
  terrain piece (rejected by the user; stands may overlap terrain, and rule 68.4 forbids it for a
  camp); recognising a camp by its unit's name (rejected: units can be renamed).

### 2. The catalogue and the pack (`camp.kinds`, `pack.data`)

- `logic/triumph/camps.ts`: `CAMPS`, a `Record<CampKindId, { name }>`, and `campArtUrl(kind)`.
- `PackSchema` gains `camps: z.array(CampSchema)`: `[]` for Generic, all four for Triumph!.

### 3. The form and adding (`pack.add-unit`, `camp.fields`, `camp.add`, `camp.add-place`)

- The form's choice becomes a union, `{ kind: "troop", type }` or `{ kind: "camp", camp }`, beside
  all the typed texts, so switching keeps them. Only the shown fields are validated.
- `logic/triumph/camp-form.ts` reads Width and Depth with `valueIn` from `terrain-form.ts` and
  `toWholeMm(…, "mu")`. The result of the form is likewise a troop or a camp to add.
- `logic/triumph/camp-row.ts` builds `table.paste` args with one unit at (0, 0).
  `shell/triumph/add-troops.ts` splits out what follows `troopRow`, so both run through the same
  `pastePlan`, dispatch and selection.
- The label stays "Troop type", though a camp isn't one: it avoids renaming a field the spec and
  tests already name, and the "Camps" heading says what they are.
- *Alternatives:* a separate "Add camp" item in the "Add" menu (rejected: another dialog for
  something each army does once); a fixed 80 × 40 mm base (the user chose a size).

### 4. The art (`camp.art`, `camp.art-files`, `camp.preview`)

- Crop four tiles from `packages/app/public/triumph/flats.webp` on the branch
  `origin/dsaltares/triumph-models-textures` (`5f2dfea`), at quality 85, keeping transparency. As
  x, y, width, height in pixels:

  | File | Tile in the atlas | Rectangle |
  |---|---|---|
  | `camp.webp` | `camp` | 1570, 1524, 475, 476 |
  | `fortified-camp.webp` | `fortified-camp` | 2583, 1621, 475, 476 |
  | `pack-camels.webp` | `pack-trains-and-herds-camp-camels` | 2087, 2303, 475, 476 |
  | `pack-donkeys.webp` | `pack-trains-and-herds-camp-donkeys` | 10, 3727, 475, 476 |

  A trial came to 100 kB. Don't commit the atlas or the script.
- They go in `public/triumph/camps/`, so the troop art's files and their test stay as they are.
  `LICENSE.md` gains a sentence about the folder.
- `troop-art.tsx` keeps drawing one quad per stand, given a texture and a size: the whole base for a
  troop, the largest square for a camp. The name `stand-art:` stays, so drag and turn previews
  already move it. The texture cache's key becomes a troop or a camp.
- *Alternatives:* stretching the art over the base (rejected: at 16 × 1 MU the tent is a smear);
  repeating it along the base (rejected: it reads as several camps).

## Risks / Trade-offs

- **The Fortified Camp's art prints "+2",** which the app never reads. → Shipped as it is, like the
  troop art.
- **On a camp 1 MU deep the art is 20 mm square** and its lettering is hard to read. → The tent is
  still recognisable, the default is 2 MU, and the unit has a name.
- **An older build refuses a file with a camp** as "isn't a saved game". → As for troops: the app is
  served from one place, so only a stale tab can hit this.

## Sources

- Triumph! rules: 16.1 and 16.2 (one camp per army, its size), 28.3 (where it goes), 28.7, 35.4 and
  62.7 (garrisons), 68.4 (no overlap), 72 (attacking one).
- The art: the mod of `triumph-troops`, https://github.com/ArkeinGuardia/Triumph_TTS (MIT).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". Choose Add › Add unit, pick "Fortified
Camp" at the end of Troop type, set Width to 6 and click "Add": a 120 × 40 mm camp with a tent
between palisades stands on the table. Drag it to your table edge, then drag a stand at it: the
stand stops at its side. Undo, copy and paste, and save and load all keep it.
