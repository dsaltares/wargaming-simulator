# Design

## Context

Builds on `docs/architecture.md`, mainly **State and commands**, the tokens' optional fields, the
**packs**, the **Clipboard in the app** and the mats' texture cache. What shapes this change:

- `StandSchema` is strict, so a new stand field is a core change. `wounds` is the pattern: absent
  when there is nothing to say, so older files and every exact JSON in the specs stay the same.
- `pastePlan` in `logic/clipboard.ts` already turns unit entries into one `table.paste` with new
  IDs, free names, and the whole block moved aside when it doesn't fit.
- `AddUnitDialog` already renders a separate `AddStandForm` for packs without formations.
- The prototype branch `origin/dsaltares/triumph-models-textures` (`5f2dfea`) has the art as one
  atlas, `packages/app/public/triumph/flats.webp`, and each tile's rectangle in
  `packages/app/src/logic/triumph-flats.ts`. Take data from it, not code.

## Goals / Non-Goals

**Goals:**
- The type is stored once, on the stand. Its name, base and art are looked up.
- `players-and-factions` can colour a stand by changing one material colour.

**Non-Goals:**
- Troop types for other games. The IDs are Triumph!'s; a second game with types is the time to
  generalise.

## Decisions

### 1. The troop is on the stand, in core (`troop.state`, `troop.command`, `troop.set-general`)

- `core/src/model/troop.ts`: `TROOP_TYPE_IDS` in the order of `troop.types#list`, and
  `TroopSchema = z.strictObject({ type: z.enum(TROOP_TYPE_IDS), general:
  z.literal(true).optional() })`. `StandSchema` gains `troop: TroopSchema.optional()` last.
- `commands/stand-set-general.ts`, modelled on `stand-set-wounds.ts`, with a new error code
  `no-troop`.
- Commands spread the stands they change, so the troop rides along. `troop.follow` tests it.
- Core knows IDs only. It doesn't check a stand's base against its type, as it doesn't check what
  a pack allows.
- *Alternatives:* on the unit (rejected: the rules give each stand a type, and players will be on
  the unit); a free-form art ID and colour, as in the prototype's `look` (rejected: it stores how
  a stand looks rather than what it is, and its colour would have to be migrated when players
  arrive); deriving the type from the unit's name (rejected: units can be renamed).

### 2. The catalogue is in the app, and the pack lists IDs (`troop.types`, `pack.data`)

- `app/src/logic/troops.ts`: `TROOPS`, a `Record<TroopTypeId, { name, group, depth }>`,
  `troopBase(type)`, and `troopArtUrl(troop)`.
- `PackSchema` gains `troops: z.array(TroopTypeSchema)`. Triumph!'s `bases` becomes `[]`.
- "Add unit" renders the troop form when `pack.troops` isn't empty, so no code tests for
  `"triumph"`. `AddStandForm`, `readStandForm` and what only they use are deleted.

### 3. Adding troops is a paste (`troop.add`, `troop.add-place`)

- `logic/troop-row.ts` builds the entries as `table.paste` args: N one-stand units named after
  the type, 40 mm apart, centred on (0, 0). `pastePlan` then gives them IDs, names and places,
  about the camera's focus rounded to whole mm.
- `shell/add-troops.ts` dispatches the result and selects the units, as `pasteClipboard` does,
  without touching the clipboard. For "no-room" it shows the existing `NO_ROOM_MESSAGE`.
- One stand is a paste too, so there is one path.
- 24 is the most stands a 48 point army can have, at 2 points each. 24 bases are 960 mm, the
  width of the table.
- *Alternatives:* N `unit.add` commands (rejected: N undo steps); a new `units.add` command
  (rejected: it would be `table.paste` with fewer lists).

### 4. One small image per type, not the atlas (`troop.art-files`)

- Crop the atlas once into 52 WebP files at quality 85 and commit them. A trial came to 892 KB,
  against 2.1 MB for the atlas. Commit neither the atlas nor its coordinates.
- The atlas IDs differ from ours for `pikes`, `spears`, `war-wagon`, `elite-cav` and `jav-cav`,
  which are `pike`, `spear`, `war-wagons`, `elite-cavalry` and `javelin-cavalry` here.
- `cwebp` and Python's Pillow can both do it. The script isn't kept.
- `public/triumph/LICENSE.md` follows `public/mats/LICENSE.md`. It names the mod, its Steam page
  and repository, Leberecht Reinhold and Arkein as its authors, the further art credits on its
  Steam page, and that the images were cropped from its texture. A unit test checks
  `troop.art-files`, as one does for the mats.
- *Alternatives:* the atlas (rejected: 4658 × 4381 pixels is about 80 MB of video memory, over
  the 4096 pixel texture limit of some devices, and every player would download the unused
  tiles); redrawing the art (rejected: the user chose this art).

### 5. Drawing the art (`troop.art`, `troop.art-fallback`, `troop.preview`)

- `renderer/troop-textures.ts`: a page-long cache like `mat-textures.ts`, keyed by URL. Textures
  are sRGB, named `troop:<type>` or `troop:<type>:general`, with anisotropy 8 because the table
  is mostly seen at an angle. Take the loading and failure states out of `mat-textures.ts` into a
  shared `createTextureCache(load, prepare)` instead of copying them.
- `stand-mesh.tsx` adds one quad on the base's top: `transparent`, matte, with a polygon offset
  against flicker, and no raycast, so picking still hits the base. The wound pip, outlines and
  handles draw above it.
- The art is an overlay on the unchanged base. `STAND_COLOUR` (`#8a8f98`) shows through, and
  white lines, black lines and yellow borders were all legible on it in a trial. The front
  marker shows through as well.
- The preview is an `<img>` of the same file on `STAND_COLOUR`.
- *Alternative:* painting colour and art into a canvas per stand, as the prototype did (rejected:
  it hides the front marker, and makes a texture per colour).

### 6. The "General" item (`troop.menu`)

- A `DropdownMenuCheckboxItem` in `edit-unit-submenu.tsx`, shown when `pack.troops` isn't empty.
- *Alternative:* making another stand the general takes it from the first (rejected until stands
  have an army: with both armies on one table it would remove the enemy's general).

## Risks / Trade-offs

- **Whether the MIT licence covers the art.** The repository's licence covers the whole
  repository, but the mod's Steam page says "all the code" is MIT, and credits several artists.
  → Ship the notice and credits. The files are separate, so they can be replaced one by one, and
  the app works without them (`troop.art-fallback`).
- **Two of the mod's images have the wrong numbers.** The general's Bad Horse prints +2/+2 and
  the general's Horde +3/+2, where the general's +1 makes them +3/+3 and +4/+3. → They ship as
  they are; the app never reads the numbers.
- **The art prints stats,** which the roadmap keeps out of this repo. → The roadmap now names the
  mod's art as the exception.
- **An older build refuses a file with troops** as "isn't a saved game". The app is served from
  one place, so only a stale tab can hit this.

## Sources

- Triumph! rules: 6.3 and 6.4 (each stand has a type and its depth), 8.1 (one general per army),
  5.1 (48 points), Appendix A (types, order, base depths and points), Appendix C.2 (the
  general's +1).
- The mod: https://steamcommunity.com/sharedfiles/filedetails/?id=2399678013 and
  https://github.com/ArkeinGuardia/Triumph_TTS (MIT, `LICENSE.md`).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!" and click "Create". Choose Add › Add unit, pick "Spear",
set Stands to 4, check "First stand is the general" and click "Add": four Spear stand in a row,
the first with a yellow border. Select one and toggle Edit › Edit unit › General. Undo, copy and
paste, and save and load all keep the types.
