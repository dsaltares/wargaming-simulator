# Design

## Context

Builds on `docs/architecture.md`, mainly its **Units** section (UAF §1–§4) and the drag edge
(UAF §5, §6). The parts this change touches:

- `core/src/model/formation.ts`: `slotCentres(anchor, facing, base, files, count)` assumes one
  base and one slot per stand; `unitCentre`, `laidOutInCloseOrder`, `layoutCloseOrder`,
  `checkCloseOrder` (`mixed-bases`, `formation-mismatch`), `hasMixedBases` and `refill`.
- `core/src/commands/`: `unit-formation.ts`, `unit-group.ts`, `unit-add.ts` and `unit-checks.ts`
  (`mixedBases`); `command-result.ts` lists the error codes.
- `app/src/logic/unit-form.ts`: `newUnitLayout` with the skirmish layout (`SKIRMISH_ROWS`
  `[3, 4]`), the Files validation and `MIXED_BASES_MESSAGE`.
- `app/src/logic/drag.ts`: `DragState.held` marks a drag that may not move anything
  (`drag.alt#close-order`).

## Goals / Non-Goals

**Goals:**
- One layout function for close order, uniform or mixed, used by the decoder, every command and
  the app's previews, so a decoded state, a command result and a preview always agree.
- With one base, every existing `state.*` scenario keeps its exact numbers: the mixed-base rules
  reduce to today's rules.
- The staggered layout moves from `app` to `core`, because `unit.formation` now needs it, and
  "Add unit" calls the same function.

**Non-Goals:**
- Storing slots or gaps in the state. The layout stays derived from `standIds`, `files` and
  the first stand's centre.
- Performance work. First-fit packing is O(stands × slots) per layout, and a regiment holds at
  most 100 stands.

## Decisions

### 1. A packed layout replaces `slotCentres` (`state.slot-size`, `state.slot-span`, `state.packing`)

- `model/formation.ts` gains:
  - `slotSize(members)` picks the most common width × depth, with a tie going to the first.
  - `slotSpan(base, slot)` returns `{ files, ranks }` or `undefined` (doesn't fit).
  - `packBlocks(spans, files)` returns each stand's front-left slot. It does first fit over a
    `Set` of taken slot numbers and scans slot numbers upward. It can't fail once every span
    fits within `files`.
  - `closeOrderLayout(firstCentre, facing, members, files)` returns every stand's centre.
    It derives P₀ from the first stand (`state.slot-centre`), adds each block's centre
    offset, and rounds with `roundMm`.
- `slotCentres` is deleted. Its callers (`laidOutInCloseOrder`, `checkCloseOrder` and
  `app/logic/unit-form.ts`'s close-order layout) call `closeOrderLayout`. A uniform unit
  gives one 1 × 1 block per stand, in slot order, so the numbers don't change.
- `unitCentre` uses the bounding rectangle of the taken blocks (`state.unit-centre`), which
  equals today's `min(files, n)` × `⌈n / files⌉` for one base.
- `checkCloseOrder` returns `{ code: "base-misfit" }` instead of `mixed-bases`.
  `hasMixedBases` becomes `closeOrderMisfit(members, files?)`. With no `files`, it checks only
  the slot fit, which is what the app's `unit.mixed-bases` asks. With `files`, it also checks
  that no span is wider (`state.slot-span#too-wide`). `unit-checks.ts` `mixedBases` is renamed
  `baseMisfit`. The decoder's path stays `units.<i>.formation`.
- *Alternatives:* storing each stand's slot index on the unit (rejected: a second source of
  truth that every command must keep in step, and a state shape change); a different P₀ rule,
  such as rounding P₀ itself (rejected: positions must be derivable from stored integers alone,
  or the decoder and the commands disagree by 1 mm. `state.relayout` handles a new first stand
  in two steps for this reason).

### 2. Re-laying keeps slot 0 (`state.relayout`, `state.refill`, `state.swap`)

- `relayFromSlot0(previousMembers, newOrder, files)` computes P₀ from the old first stand,
  places the new first stand at `roundMm(P₀ + its block offset)`, then calls
  `closeOrderLayout` from it. Refill and swap both use it, and so do `unit.group` and
  `unit.formation` into close order (whose first stand doesn't change, so it is a no-op step).
- `refill(unit, removedIds)` works over the packed blocks. It finds the empty slots, moves the
  last one-slot stand forward into each earlier gap, then orders the stands by front-left slot.
  For one base this is today's algorithm.

### 3. `unit.swap` (`state.swap`)

- New `commands/unit-swap.ts`: args `{ unitId, a, b }` (zod key order `unitId`, `a`, `b`, so it
  encodes canonically), dispatched in `apply-command.ts`. New error codes `stand-not-in-unit`
  and `not-close-order` in `command-result.ts`.
- After the swap and re-lay, the unit goes through `placeNewUnit` (`state.placement`), as
  `unit.formation` does. Swapping stands of one span can't change the block's footprint, so
  placement is a no-op for uniform units. A mixed swap can reshape the block, which may then
  need to move aside.
- *Alternatives:* a general `unit.reorder { standIds }` (rejected for now: only swap is
  specced, and a swap logs the player's intent); refusing a swap that reshapes the block
  (rejected by the human: swap and re-pack).

### 4. Staggered layout in core (`state.stagger`, `state.stagger-place`, `state.set-formation`)

- New `model/stagger.ts`: `staggeredLayout(members, files, chain, facing, centre)` returns
  rounded centres, ported from `unit-form.ts`'s `skirmishLayout` with `[F, F + 1]` rows. The
  turn uses `sinF`/`cosF` without rounding the offset. `Math.sqrt` and `Math.round` are
  IEEE-exact, so the determinism plugin needs no exception.
- `unit.formation` args gain `stagger: z.int().min(1).max(100).optional()`, after `formation`.
  When it is present it needs `formation.type === "skirmish"` (else `invalid-formation`). The
  command calls `staggeredLayout` at `unitCentre`/`unitFacing` of the unit as it was, then
  `placeNewUnit`.
- `app/logic/unit-form.ts` `newUnitLayout` calls `staggeredLayout` with facing 0 and the focus as
  the centre. The form fields keep one `files` string. Switching formation resets it to 5
  (close order) or 3 (skirmish), and the Formation dialog's defaults come from the unit
  (`unit.formation-dialog`).
- *Alternatives:* storing `files` in the skirmish formation (rejected: it would only describe a
  past layout and goes stale as soon as a stand moves); the app sending `stands.move` after
  `unit.formation` (rejected: two log entries for one intent, and undo would split them).

### 5. The swap drag (`drag.swap`, `drag.alt`)

- `logic/drag.ts`: the `dragging` state gains `swap?: { unitId; targetId?: EntityId }`. It is
  set at press time when the grabbed selection is exactly one stand held in close order, and
  `held` stays for the several-stands case. On `move`, the edge passes the stand under the
  pointer, excluding the dragged one (a new `hoverStandId` on the `move` event, from the edge's
  existing hit test). `targetId` is kept only if that stand is in the same unit. `release` with
  a `targetId` returns `{ type: "unit.swap", args: { unitId, a, b } }`. `cancel` and other
  releases return no command.
- The preview draws the dragged stand at `start + (pointer − offset − start)`, unclamped and
  with no contact search: it is only a pointer. The other stands stay in place.
- `stand-mesh.tsx` adds an outline named `stand-swap-target:<id>`, drawn from a
  `swapTargetId` that the drag edge publishes in `hover-store.ts`. It uses the selection colour
  at a thinner width, so it differs from both the selection and the warning outline.
- *Alternatives:* previewing the swapped layout live (rejected: a mixed swap can reshape the
  block, so a live re-pack is noisy, and the outline is enough to aim with); a plain drag of a
  selected stand (rejected by the human: Alt keeps stand work separate from unit moves).

### 6. Dialogs (`unit.formation-fields`, `unit.files-range`, `unit.mixed-bases`, `unit.formation-dialog`)

- `unit-form.ts` gets `filesRange(members)` → `{ min, max }`, from `slotSize` and `slotSpan`,
  and the message `Enter a whole number from ${min} to ${max}.`. `MIXED_BASES_MESSAGE` becomes
  "Close order needs bases that fill one slot or a whole block of slots."
- `unit-form-fields.tsx` shows Files in skirmish when the form passes a `layoutSkirmish` flag.
  "Add unit" always passes it; the Formation dialog passes it when the unit is close order. The
  Group dialog never passes it.
- `formation-dialog.tsx` builds `unit.formation` with `stagger` from Files when the unit was
  close order and Skirmish is chosen.

### 7. Testing

| Spec | Layer |
|---|---|
| `state.slot-size`, `state.slot-span`, `state.packing`, `state.relayout`, `state.refill`, `state.swap`, `state.stagger*`, `state.set-formation`, codes | `core/test` unit tests. Mixed fixtures (`state.packing#monster`) go in `core/test/fixtures.ts` |
| `unit.files-range`, `unit.mixed-bases`, `unit.skirmish-layout`, `unit.formation-fields` logic | `app/test/unit` over `logic/unit-form.ts` |
| `drag.swap` reducer paths | `app/test/unit` over `logic/drag.ts` |
| `drag.swap`, `drag.alt` pointer and outline, dialogs | `app/test/browser` |

## Risks / Trade-offs

- [The half-mm offsets of odd slot sizes (a 50 × 50 block in 25 mm slots is offset 12.5 mm)
  shift neighbours by up to 1 mm after a swap or refill changes the first stand] → Accepted, like
  today's rounding. Positions stay derivable, so decoding never disagrees. Scenarios use 20 mm
  slots to keep their numbers exact.
- [First fit can leave holes (`state.packing#gap`) that look odd] → The player can swap stands or
  change files. The rule is simple and predictable, as the human chose.
- [`base-misfit` replaces `mixed-bases`, so code and tests that name the old code break] → No
  saves or external clients exist yet. Every use is in this repo and changes in the same
  tickets.
- [The swap preview ignores contact, so the dragged stand may be drawn over others] → It is
  drawn only during the drag, and nothing is committed except the swap.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Then:
1. Add a 10-stand close-order unit, Alt+drag its front-left stand onto a rear-rank stand, and
   watch them swap.
2. Add a one-stand unit on a "Square 50 mm" base, select it together with the regiment, and
   group them in close order with 5 files. The big base takes 2 × 2 slots.
3. Choose Formation… → Skirmish. The unit spreads out in staggered rows with the regiment's
   files.
4. Add a skirmish unit with Files 2 to see rows of 2 and 3.

## Open Questions

None.
