# Design

## Context

Builds on `docs/architecture.md` and on `triumph-list-import`, which made the armies the one place that knows of
every stand off the table, so that losses could join them. What shapes this change:

- `army.take-off` already moves the stands of whole units off the table, in one step of the history, and Delete
  already becomes one during the deployment (`delete-selected.ts` asks `take-off.ts` first).
- An off-table stand always has a `troop`, and core and the panel rely on it. A camp has none.
- `withGarrisonsFollowing` runs after a camp leaves the table and sends its garrison to the reserve. A sacked
  camp's garrison must not go there.
- Every battle card that changes what a lost stand counts for is already in the stand's `halfPoints`.

## Goals / Non-Goals

**Goals:**
- The losses are in the game state, so they are saved, undone and, later, shared with a remote player.
- Lost points and the victory condition are worked out from the state and never stored.

**Non-Goals:**
- A record of when or how a stand was lost. The history has it.

## Decisions

### 1. `lost` is a place, not a list of its own (`army.off-table`, `army.commands`)

- `OFF_TABLE_PLACES` in `core/src/triumph/army.ts` gets `lost`, and the `place` of `army.take-off` gets it too.
  "Back to reserve", the general, undo, import and unique IDs then work on lost stands as they are, and there is
  no new command. `army.set-place` accepts `lost` because it takes any place; no button uses it.
- *Alternatives:* a `stand.lose` command (rejected: the same as `army.take-off` but for one word); a `lost` flag
  on a stand that stays in `stands` (rejected: core's geometry, overlap and drawing rely on every stand there
  being on the table).

### 2. Lost camps have their own list (`army.lost-camps`, `army.lose-camp`)

- An army's optional `lostCamps`, absent when empty, with the camp's ID and kind. `withArmy` keeps an army that
  has only lost camps, and `idsInUse` and `repeatedIds` look at them too.
- `army-take-off.ts` marks the garrison lost before it removes the units, so `withGarrisonsFollowing` finds no
  garrison to send back and needs no change.
- `army-discard.ts` takes lost camps too, which is what "Remove" applies. A camp's size and place aren't kept, so
  a camp can't come back that way: undo does that, or "Add unit".
- *Alternatives:* an off-table stand with either a `troop` or a camp kind (rejected: every reader of `offTable`
  would have to handle stands without troops, for a place that only one kind of row uses); a number of sacked
  camps (rejected: the row couldn't name the camp).

### 3. Delete (`army.delete`, `army.delete-lost`, `army.menu`)

- `take-off.ts` gives the `army.take-off` for `reserve` while the "Deployment" card shows, for `lost` when the
  `battle` is `done`, and else null; `delete-selected.ts` stays as it is. Cut calls `removeCommand` directly and
  so stays a plain removal.
- `done` decides, not "no card shows": a game arranged by hand has no moment when its battle starts, and there
  Delete is how units are tidied away. "Lost" in the submenu works in those games.
- *Alternative:* a "Start battle" item (rejected by the user, as was counting every Delete).

### 4. Points and victory (`army.lost-points`, `army.victory`)

- `core/src/triumph/losses.ts`: `lostHalfPoints(state, seat)` and `victorSeat(state)`, pure, in half points like
  the rest of `army.ts`. They are in core because a network host or an AI will need them.
- At most one player can meet the condition, since it needs strictly fewer points lost, so it returns one seat or
  `null`.

### 5. The panel (`army.lost-section`, `army.victory`)

- `logic/triumph/army-panel.ts` gives the "Lost" section, whose rows are `armyRows` and then the camps, and the
  victory text. A row says which button it has, instead of the panel working it out from the place.
- The victory text is an `<output>` above the players' parts, so screen readers announce it when it appears.
- *Alternatives:* a card on the table, where the "Deployment" card was, and a toast (both rejected by the user:
  the panel is enough).

### 6. Order of work

The state (`army.state`, `army.off-table`, `army.lost-camps`) comes first. Then `army.take-off` and
`army.discard`; then, independently, Delete and the menu, and the points, the victory condition and the panel.

## Risks / Trade-offs

- **With the panel closed, nothing shows that Delete now records a loss, or that someone has won.** → The user's
  choice. The stand is in the panel's "Lost" and undo brings it back.
- **A unit added by mistake after the deployment and then deleted counts as lost.** → Undo, or "Back to reserve"
  and then "Remove".
- **Setting up a second battle in the same game keeps the losses.** → Importing a list clears them, and so does a
  new game.
- **An earlier version of the app can't load a file with losses.** → It refuses the file with its usual message.

## Sources

Triumph! rules 2 (victory conditions), 40.11 (a flank march that never arrives) and 72.4 (sacked camps). The
[battle card rules](https://wgc-battle-cards.s3.us-east-2.amazonaws.com/triumph-battle-card-rules-v1-4+with+TOC+mod.pdf),
version 1.4: the "Victory Conditions" of each card, Supporting Bowmen set aside, Fortified Camp and Standard
Wagon.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!", leave "Set up the battle" checked and click "Create". Import a list from
Triumph! Army Builder for each player, go through the wizard and click "Place terrain". On the "Deployment" card
add a camp, place some troops, garrison the camp in the "Armies" panel, and click "End setup". Select a stand and
press Delete: the panel shows it under "Lost" with its points out of 16. Delete the camp: 8 points more, and its
garrison is lost too. Once 16 points are lost the panel says who meets the victory condition. Click "Back to
reserve" on a lost stand to take it back.
