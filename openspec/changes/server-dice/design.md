# Design

## Context

Builds on `docs/architecture.md` ("The shared history", "Shared tables", "Dice") and on `shared-table`'s design. What
shapes this one:

- A `dice.roll` already carries its faces, and `core` never draws. Steps, logs and replays need nothing new: only
  **who makes the command** changes.
- A browser sends `Change`s, and the server stores and sends back the same type. The two have to differ now.
- The shared store shows a change before the server answers. A roll can't be shown before it is drawn.
- The Triumph! wizard uses a roll's faces in the line after `dispatch` (`rollTwoD6`), so it has to learn to wait.

## Goals / Non-Goals

**Goals:**
- One way to roll for every caller, the same at `/play` and at a shared table.
- The server's part is a pure function in `core` with an injected random source, tested without a network.

**Non-Goals:**
- Proving to players that the server is fair (commit and reveal, published seeds).
- Moving the terrain wizard's other random choices.

## Decisions

### 1. Requests and changes (`online.draw`, `online.reroll`)

`core/src/shared/change-request.ts`, what a browser may send, a discriminated union with an `id` each:

- `command`, `undo` and `redo`, as in `ChangeSchema`, but a `command` of type `dice.roll` or `dice.reroll` isn't valid.
- `roll`: `{ id, dice, target }`, with 1 to 50 `DieKind`s.
- `reroll`: `{ id, which, replaces }`. `replaces` is the hash of the `rolls` its player was shown (`hashRolls`, next to
  `hashPlayers`), the same idea as in `players.set`.

`changeOf(state, request, random)` returns the `Change` to apply, or a refusal. It turns a `roll` or `reroll` into a
`command` change **with the same `id`**, holding the drawn `dice.roll` or `dice.reroll`. When `replaces` differs it
refuses with the new `rolls-changed`. Other requests are returned as they are.

`ChangeSchema`, `StepSchema`, the log and the hash don't change. So old logs still replay, there is no migration, and a
page from before the update still understands every step.

- *Alternatives:* new commands without faces, drawn inside `apply` (`core` must be deterministic, and replays would
  differ); a seed from the server and faces computed from it in `core` (a second way to store a roll, and old logs need
  the first); naming the roll by its number (an undo and a new roll give the same number).

### 2. Drawing (`dice.draw`)

`app/src/logic/dice-draw.ts` moves to `core/src/dice-draw.ts`. It is pure and takes its `RandomSource`, so `core` keeps its
ban on random sources. The app keeps `cryptoRandom` for `/play` and for terrain. The server's source is
`() => randomInt(2 ** 32)` from `node:crypto`, made in `main.ts` and passed to `createLiveGames`, so tests pin results and
`router.ts` still imports nothing from Node.

- *Alternative:* sharing `cryptoRandom`'s batches (saves nothing that matters at human speed).

### 3. The server (`online.draw`)

- `table.send` decodes each item with `ChangeRequestSchema`. Anything else is refused as `invalid`, as today.
- `applyIn` in `live-games.ts`, inside the game's queue: check the seat, look the `id` up, and only then `changeOf`,
  `applyChange`, store, send. So a resend finds its step and is never drawn again, and two rerolls can't both see the
  same rolls. Faces leave the server only once they are stored: if storing fails, nobody has seen them.
- The answer to an accepted `roll` or `reroll` also has the `command` that was stored, read from the log for a resend.

### 4. Rolling through the store (`online.roll-wait`)

`AppliedStore` gains:

- `roll(request, onRolled?)`, with `{ dice, target }` or `{ which }`. `onRolled` gets the faces of this request's own roll.
- `isRolling()`: whether one's own roll is on its way. Subscribers hear it change.

The **solo store** takes the random source, draws, dispatches and calls `onRolled` before it returns. `isRolling()` is
always false there, so `/play` behaves as it does now.

The **shared store**:

- A `roll` or `reroll` is pending like any other change, in order with the others and resent with the same `id`, but
  `shownHistory` skips it. `dispatch` refuses dice commands, so no caller can go around this.
- It is over when its step arrives or its answer does, whichever is first, and `onRolled` runs once. Both are needed: the
  connection can drop between them, and a table that loads the whole game gets no step for it.
- `onApplied` fires for one's own roll when its step arrives, unless it is one the table catches up on. That starts the
  tumble, as for someone else's roll. A roll that arrives with a catch-up is at rest (`online.dice`), and `onRolled` still
  runs.
- `rolls-changed` gives the message of `online.reroll`.
- While `isRolling()`, `roll`, `undo` and `redo` do nothing. An undo would otherwise name the step before the roll, and be
  refused once the roll is numbered.

"Undo" and "Redo", the Dice panel, the card dialog and the wizard read `isRolling()`. "Rolling…" is one component with
`role="status"`, shown 1 second after `isRolling()` became true.

- *Alternatives:* a tumble that starts at once and is steered onto the faces later (a pose depends only on the command and
  the roll, `dice.tumble`, and every screen shows the same one); an undo that waits for the roll (pressed by someone who
  can't see what it would undo); a `dispatch` that returns a promise (every caller would change, for two commands).

### 5. The dialogs (`online.dialog-rolls`)

- `rollTwoD6` and `drawCard` take a callback in place of their return value.
- The wizard ignores its callback once it is unmounted. While rolling, its content is in a disabled `fieldset`, and the
  footer's buttons but "Cancel" are disabled.
- The "Terrain card" dialog's callback sets the card in its store, which outlives the dialog.
- The first roll of the wizard still comes after its `players.set` and imports, which `changesToSend` already holds in
  order.

### 6. Order of the work

Every merge to `main` is released, so each has to work: first the server accepts requests, then the app sends them, and
last the server refuses dice commands.

### 7. Tests

- `core`: `changeOf` with a fixed source, and the request schema. The seeded simulation of three browsers gains rolls and
  rerolls, with drops and resends: all end with the same hash, and no `id` is drawn twice.
- `server`: `online.draw` and `online.reroll` over real WebSockets, with an injected source.
- `app`: the shared store with a fake connection and a fake clock, for waiting, resends and `onRolled`. One browser test for
  the Dice panel, the wizard and the card dialog each.
- End to end: the existing test in which Bo rolls and Ana sees it.

## Risks / Trade-offs

- **Every roll takes a round trip.** → Usually far below the 1200 ms tumble. The buttons are off meanwhile, so that a second
  click isn't a second roll.
- **A connection that goes silent leaves "Rolling…" for up to 15 seconds**, until it counts as lost. → Accepted, as for other
  changes.
- **A page from before the update can't roll.** Its dice are refused with the message of `online.own`, until it is reloaded.
  → Accepted: few games are played today, and the alternative is to go on accepting chosen faces.
- **Undo and roll again gives new dice.** → Decided in the roadmap. Everyone sees who undid, and the log keeps both.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`. It makes `ana@example.com` and `bo@example.com`, both with the password
   `password1234`.
2. Sign in as Ana, choose "Play online", create a Triumph! game, and click "Open table". Join as Bo in a private window,
   with the invite link from the game's page, and open the table there too.
3. Roll dice with a target in one window: both tumble onto the same faces. Click "Reroll failed" in both at about the same
   time: if both requests cross, one window reads "Someone else rolled first. Nothing was rerolled."
4. Choose "Game", "Table", "Set up battle…" and go through the wizard. Its rolls show in the other window too.
5. Throttle the network in the browser's developer tools and roll: the buttons are off until the dice arrive, and
   "Rolling…" shows after a second.
