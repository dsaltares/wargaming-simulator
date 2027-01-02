# Design

## Context

Builds on `docs/architecture.md` ("How a change to the game flows") and the designs of `triumph-setup`, `shared-table`, `server-dice`
and `finished-games`. What shapes this one:

- The wizard is already a pure reducer over plain data (`terrain-wizard.ts`), held in a `useReducer`. Only where its state lives
  has to change.
- `battle` is the precedent: one field of the game state, one command that replaces it, a card that follows it.
- Everything in a game's log or state reaches every player's browser. So an army that must stay hidden can't be in either.
- `gamePlayers` rows are deleted when a player leaves, which is also when their chosen army should be forgotten.
- Faces reach the wizard through the asker's browser today. If it closed between the roll and the next command, the roll
  would be in the log and not in the setup.

## Goals / Non-Goals

**Goals:**
- One setup, for solo and shared tables, whose state is only in the game.
- The room can't leak: what is hidden is never sent.

**Non-Goals:**
- A general setup engine for packs. A second game will show what it needs.
- Enforcing the rules of the setup in `core` or on the server. They stay in the app, as for the deployment.

## Decisions

### 1. The setup is one field, replaced as a whole (`prep.state`, `prep.set`, `prep.race`)

- `core/src/triumph/setup.ts`: `SetupSchema`, with the checks of `prep.steps` in a `superRefine`, and the few functions they
  and the commands need, moved from `terrain-wizard-state.ts`: `contest`, `higher`, `decided`. Scores aren't stored, since faces and
  ratings give them. `GameStateSchema` gets `setup` before `battle`, and the check that there is only one of the two.
- `WizardState` becomes a view of it: names come from the players, and `terrain-wizard.ts` keeps its reducer and its rules, now
  from `Setup` to `Setup`. The panel dispatches `setup.set` with what the reducer returns.
- A `setup.set` change carries `replaces`, the hash of the setup its sender saw, as `players.set` does. It is absent in the
  command itself, so solo play needs none. A refusal is `setup-changed`. The store shows the message of `prep.race` unless the
  hash of the game's setup equals that of the refused one. Several quick changes of one player fit each other, as each
  `replaces` is taken from the state with the pending ones applied.
- `battle.set` fails with `setup-in-progress` while there is a setup, so a late "Done" can't give a state both. It is taken back
  without a message, whether by the server's answer or by the other player's step: the panel already shows what happened.
- *Alternatives:* **one command per choice** (rejected: some twelve commands, and every rule of the terrain in `core`, for
  two people who mostly take turns); **state on the server beside the game** (rejected: undo, saving, replays and catching up
  would have to be built again); **sharing the dialog's local state as a preview**, as `live-moves` does (rejected: lost
  with the connection).

### 2. Rolls are drawn into the setup (`prep.roll`, `online.draw`)

- `AppliedStore` gains `rollSetup()`. Solo, it draws two faces and a seed and applies `setup.roll`. Shared, it sends the request
  `{ id, type: "setup-roll", replaces }`; `changeOf` checks `replaces`, draws, and makes the command. The refusal is silent.
  `setup.roll` joins `DRAWN_COMMANDS`, `isRolling()` covers it, and the tumble listens to it beside `dice.roll`.
- A card's layout stays in the app: `terrain-layout.ts` leans on the gallery, the units and path drawing. The browser that
  asked for the card lays it out when the roll arrives and dispatches `setup.set`. If it closed in between, `layout` stays `null`,
  the panel shows the card without pieces, "Place terrain" is disabled and "Lay out again" works. Undoing once after a draw
  gives that state too.
- *Alternative:* laying out in `core`, so the server could do it with the draw (rejected: moves ten files and the units into
  `core` to close a gap that one click closes).

### 3. Ending and starting again (`prep.finish`, `prep.restart`, `battle.state`)

- `setup.finish` does in one step what `battle.set` and `terrain.set` did in two, so one undo goes back to "Card". It calls their
  `apply` functions.
- `battle` gains an optional `armies`, so that starting again needn't ask for ratings. If a faction has changed since, a value
  that isn't an entry of its list is left unanswered. Deployments saved before have none and start from the factions.
- `players.set` starts an army's fields anew (`prep.faction`). That is in `core`, in a function named by `players-set.ts`, because
  the "Players" dialog and the panel must do the same. It reads the army lists, which `core` has.

### 4. The panel (`prep.panel`, `prep.hide`, `prep.preview`)

- `shell/triumph/setup-panel.tsx` replaces `terrain-wizard-dialog.tsx` and shares a frame with `deployment-card.tsx`: place, width,
  heading, "Hide" and "End setup". Its height ends above the list of players in the bottom left corner. The step components
  are reused in one column of 320 px. "Import list…" and "Start again" stay dialogs, since the player opens them.
- `battle-wizard-store.ts` goes, as the game says whether there is a setup. A `setupViewStore`, made with `createViewStore`, holds
  whether it is folded and for which step the player acts for the other.
- `renderer/triumph/terrain-preview.tsx` draws the layout with the terrain's own components at half opacity, and the terrain layer
  draws nothing meanwhile. The pieces aren't in the game's terrain, so clicks, measuring and contact ignore them.
- `card.dialog`'s current card follows the setup's in the store's subscription, at every table.
- *Alternatives:* a dialog on both screens (rejected by the user: a pop-up for whoever didn't open it, and it covers the
  dice and the terrain); a fourth right-hand panel (rejected: at 480 px only one fits).

### 5. Whose step it is (`prep.turn`, `prep.act`)

- `logic/triumph/setup-turn.ts`, pure, gives the side that owns the setup's or deployment's step, or none. The players event of the
  table feed gains each player's `seat`, or `null`, and the store offers the viewer's own. A side whose seat no account has is
  everyone's, which covers solo play, older games and a free seat with one rule.
- Nothing is checked on the server: "anyone can move anything" holds here too.
- A step's read-only form is its text, not disabled controls, which look broken to someone who is waiting.

### 6. The room's data (`room.*`)

Migration `006-rooms`, with a `down`:

- `games.inRoom`, 0 or 1, default 0, so older games have no room; and `games.hadRoom`, 0 or 1, default 0. New Triumph! games get 1 and
  1. The pack says which games have a room, with a flag `room` in `core`'s packs, never a test for `"triumph"`.
- `gamePlayers.army`, JSON or null, `gamePlayers.ready`, 0 or 1, and `gamePlayers.seat`, 1, 2 or null, set when the room closes.

`core/src/triumph/room-army.ts` is the schema of an army: faction, three fields, and the list's name, cards and troops as the browser
parsed them. `roomArmyProblem` checks it against the faction's entries, for the form and the server alike. `server/src/lobby/room.ts` has
the transactions, and `lobby.ready` and `lobby.unready` are HTTP mutations. `lobby.game` adds the room: one's own army, whether
each other player is ready, and both armies only once `inRoom` is 0. `listGames` doesn't change.

- *Alternative:* the armies as steps in the log, hidden by the app (rejected: they would be sent, and undo could take
  back the reveal).

### 7. Closing the room and going back (`room.start`, `room.unready`, `room.leave`)

- `LiveGames` gains `changeRoom(gameId, run)`, in the game's queue like `changeResult`, so no roll slips in between. All that reads or
  sets `inRoom` runs there: ready, unready, leaving, deleting an account and reopening.
- When the last player gets ready, one transaction sets the seats, sets `inRoom` to 0 and stores the table. `core`'s `roomStart(armies,
  newId)` makes its state by applying `players.set`, `army.import` and `setup.set` to a new game. It is stored as the **base** of the
  table, so nothing can be undone.
- A table that existed before is stored over: `baseState` and `state` are the new start, `baseSeq` is its last `seq`, as in
  `online.rules-change`. So the log keeps its steps and the numbers go on without a gap.
- Back in the room, `LiveGames` drops the followers with a new reason, `room`, sent as `PRECONDITION_FAILED`, which the page answers by
  going to `/games/<id>`. It also forgets the history, so that the next follower loads the new one. `follow` and `send` refuse with
  the same code while `inRoom` is 1.
- **A table that was away** may reconnect with the same `seq` as the new base. `table.follow` therefore also takes the hash of the
  state the table has at that `seq`, and sends the whole game when it isn't the base's (`room.unready#stale`). Older pages
  leave it out and are then corrected by `online.hash` at the next step.
- "Not ready" needs a setup at `topography` without rolls, and no `setup.roll` among the commands that count in the
  history. So a roll that was undone doesn't count, and "Start again" in a battle, which nobody could undo after going back
  to the room, doesn't bring "Not ready" back. Neither does a game without a setup have it, as after "End setup": going back
  would wipe what was placed by hand.

### 8. Joining a battle (`room.take-over`)

`joinGame` gives the newcomer the free seat when the game `hadRoom` and isn't in it, and then sends a `players.set` through the same path as
a player's change, with an ID the server makes. If it fails, joining still holds, and the name can be changed in "Players…".

### 9. The page (`room.army`, `room.reveal`)

`pages/triumph/room.tsx` reuses `faction-field.tsx`, the three fields of `topography-step.tsx`, extracted, and `import-list-dialog.tsx`. None
of them may import `renderer/`, so that the game's page still loads no 3D code. The army lists are large, so the room is
loaded on demand. While the player edits, the page's 5-second refresh changes the others' part only.

### 10. Order of work

The `core` part comes first. Then two tracks that don't touch: the panel at `/play`, then at a shared table with turns; and the room
on the server, then its page. Until the room is complete, no game is created with `inRoom` 1. The last ticket turns it on.

### 11. Tests

- `core` and `app/src/logic`: the schema, the commands, whose step it is, and the panel's texts.
- `server`, with real WebSockets and a file database: `room.*`, `prep.race`, and that hidden armies appear in no answer.
- Browser mode: one wiring test for each requirement that needs it. The wizard's existing tests keep their scenario IDs and
  render the panel.
- End to end, on the production build with two browser contexts: both get ready, roll, place the terrain and reach the first
  camp.
- The test helpers that create online Triumph! games get an option that makes both players ready. `yarn seed` creates only
  accounts, so it stays as it is.

## Risks / Trade-offs

- **Two people changing different fields of the setup at the same moment: one is taken back.** → Each step has one player, and
  in a game with a room the armies are answered before the table opens.
- **A short window without a layout after a card is drawn.** → One round trip. "Lay out again" mends it.
- **More undo steps than before**, one for each choice. → Undo is now the way back through the setup, for both.
- **A hidden army could be guessed from the log's size or timing.** → Accepted: only "ready" is sent.
- **A page from before the update can't decode a state with a `setup`.** → It already reads "This page is out of date".

## Migration Plan

`006-rooms` only adds columns with defaults. Games from before have neither room nor seats. A game file with a `setup` can't be
loaded by an older version of the app. Going back means the `down` and losing the games that are in a room or a setup.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`. Sign in as `ana@example.com` (password `password1234`), choose "Play online", create a
   Triumph! game, and copy its invite link.
2. In a private window, sign in as `bo@example.com` (same password) and join through the link. Put the windows side by side.
3. As Ana, choose a faction and click "Ready". Bo's page reads "Ana: ready" and not which faction. Do the same as Bo: both
   pages show both armies and "Open table".
4. Open the table in both windows. Roll as either player: the dice and the scores show in both panels. Go on to "Pieces": one
   window has the controls and the other reads "Waiting for". Try "Act for" and "Hide" there.
5. Draw a card, turn it, and see the terrain move on both tables. Click "Place terrain": the "Deployment" card names the first
   player. Press Ctrl+Z: both are back at "Card".
6. At `/play`, create a Triumph! game with "Set up the battle" checked: the same panel, with every control.
