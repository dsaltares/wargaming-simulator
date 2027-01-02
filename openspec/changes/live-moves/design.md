# Design

## Context

Builds on `docs/architecture.md` ("How a change to the game flows") and the designs of `shared-table` and
`finished-games`. What shapes this one:

- Every gesture already computes what it draws with the same `core` functions as its command, and moves Three objects
  directly. Another table only has to draw the same result.
- The spike of `shared-table` measured drag traffic on this socket: 8 players at 60 Hz took 14% of a core, 99% within 7 ms.
- tRPC calls `createContext` once per WebSocket (read in `@trpc/server` 11's `ws.ts`), so `ctx.live` identifies a
  connection, and its `table.follow` and `table.preview` calls can be told to belong together.
- A page from before the update ignores a `TableEvent` it doesn't know, since `received` in `shared-store.ts` switches on
  the type.

## Goals / Non-Goals

**Goals:**
- One way out and one way in for the five gestures: stand drag, loose token drag, terrain drag, turn and wheel.
- Previews can't damage a game: they never pass through the queue, the history, the hash or the database.

**Non-Goals:**
- Locks, and any rule about who may drag what.
- Smoothing between two places (see Decision 4).

## Decisions

### 1. What is sent: absolute places (`live.drag`, `live.feedback`)

`core/src/shared/preview.ts`, a Zod schema:

- `stands`, `terrain` and `looseTokens`: lists of `{ id, position, facing }` (tokens have no facing), where the sender
  draws them, on the 0.1 mm grid. Empty lists are left out.
- `feedback`, absent after the release: `{ type: "move", standId }`, `{ type: "wheel", pivot, from, radius, turn }`, or
  `{ type: "name", at }`, with `at` the ID of the grabbed piece or the first turned stand.

Each message is the whole preview of its connection and replaces the one before. `null` ends it. The ghosts and the move
line's start come from the watcher's own game state, and the distances are computed there, in the watcher's units.
`wheelArc` and the meshes of `move-feedback-mesh.tsx` and `move-label.tsx` are reused.

With absolute places a step that arrives before or after the end of its preview draws the same thing, so the order of the
two doesn't matter. That is what makes `live.end#release` and `live.end#again` work.

- *Alternatives:* **the command the release would apply**, which each table applies to its own state. It is smaller and
  needs no new shape, but a `units.move` is relative: between the step and the end of the preview the unit would be drawn
  moved twice, and `drag.swap` has no command while it is held. **Pointer positions**, replayed through the sender's
  controller: selection, "Snap" and Shift would have to be sent too, and any difference in state gives another result.
- Cost: about 70 bytes for each stand. A 60-stand block at 30 messages a second is about 130 kB/s for each watcher, while
  it is dragged. Accepted.

### 2. The sender (`live.rate`, `live.end`)

- `AppliedStore` gains `sharePreview(preview | null)`, which does nothing at a solo table. The controllers call it where they
  draw (`drag-controller.ts`, `loose-drag-controller.ts`, `terrain-drag-controller.ts`, and each `TurnSubject` of
  `rotate-controller.ts`), and with `null` when they end. Building a preview from a gesture's state is pure, in
  `logic/preview.ts`. A press that hasn't moved, and a drag that may not move anything, share nothing.
- `logic/preview-sender.ts`, pure, with the time passed in: sends at once if the last message is 33 ms old or more, and
  otherwise the latest preview when it is. An equal preview isn't sent again.
- **After a release**, the store knows the ID of the change that the gesture dispatched. It keeps those places in what it
  sends, without feedback, until that change is answered, accepted or refused. A new drag meanwhile is merged over them,
  by piece.
- It doesn't wait for an answer before the next message, or a slow connection would slow the rate. With 10 unanswered
  ones it holds back and keeps only the latest. An error is ignored.
- Nothing is sent while `canChange()` is false. After a reconnection nothing is left to send: the drag has ended
  (`online.disconnected`).

### 3. The server (`live.access`, `live.drag#late`, `live.rate#slow`)

- `table.preview({ gameId, preview })`, a mutation on the WebSocket only, like `table.send`. It checks the shape, finds
  the connection's follower of that game, and passes the preview to the other followers. Without a follower, or with a
  result on the game, it does nothing.
- It uses **no queue and no database**. A follower was checked when it began, is checked again every minute and at each step,
  and is dropped at once when its player leaves, so being one is enough. `isFinished` would be a query for each message:
  `LiveGame.result`, which is kept up to date for followers, answers it.
- `Follower` gains `connection` (the `ctx.live` object), an `id` the server makes, and `onPreview`. `LiveGame` keeps each
  follower's latest preview, in the order the drags began, and gives them to a new follower. When a follower goes, or the
  game gets a result, the others are told `null`.
- The new `TableEvent` is `{ type: "preview", from, by, preview }`, with `from` the follower's `id` and `by` the username. Like
  the players, it is tracked with the last `seq`, so it doesn't disturb catching up.
- **A follower that can't keep up** needs care: tRPC's adapter calls `client.send` without looking at the socket's buffer, so
  the feed never notices, and old places would pile up in memory. `createContext` gets the socket as `res`, so `ctx.live`
  gains `isBehind()`: whether `bufferedAmount` is over 64 kB. While it is, the feed holds previews back, keeping only the
  latest for each `from`, and looks again every 50 ms (an injected timer). Steps are never held back or replaced.
- *Alternatives:* a second WebSocket or a binary protocol (more to keep alive, and the spike shows no need); WebRTC
  between browsers (needs a relay server, and shows players each other's addresses).

### 4. The watcher (`live.drag`, `live.same`, `live.apart`)

- The store keeps the others' previews by `from` and offers them as a readable store, `othersPreviews`. They are dropped when
  the connection ends, when the whole game is loaded again and when the game gets a result. They never touch
  `shared-game.ts`.
- `logic/others-previews.ts`, pure, decides what is drawn: it leaves out pieces that are gone, those held by one's own
  gesture (`Held`), and those that an earlier preview has. A preview left with nothing gets no label.
- `renderer/others-preview-edge.ts`, a frame edge after the input edges and before the labels: draws stands with `drawStands`,
  discs with `looseDiscPose`, and pieces by moving their group and outline. It draws in every frame while there are
  previews, because a render of a component puts its object back, and puts back what is no longer previewed. The
  `createPreview` and `turnDrawn` helpers of the drag and turn controllers are extracted and shared, not copied.
- Places are drawn as they arrive. At 30 a second a drag looks continuous.
- The pointer needs no change: it already casts onto the drawn objects, and a drag already starts from the game state.
  Rotate and wheel handles of a selected unit stay where the game has it.
- `dragStore` stays one's own. So `loose.cover-outline` and the bounced light ignore the others' drags, and shadows, which
  compare the objects themselves, follow them.
- *Alternatives:* gliding to each new place over 100 ms (smoother on a bad connection, but adds delay and a second clock to
  every test; can be added later without changing the messages); putting previews into the state given to the components
  (contact and measuring would then use them, and every message would render React components).

### 5. Tests

- `core` and `app/src/logic`: the schema, the sender with a clock passed in, what is drawn when drags overlap, and the previews
  of all five gestures.
- `app`'s shared store with its fake connection: `live.end`, `live.same` and the watcher's reconnection.
- `server`, with real WebSockets: `live.access`, `live.drag#late`, `live.end#closed`. `live.rate#slow` is a
  unit test of the feed with a fake `isBehind`.
- Browser mode: one wiring test for each of `live.drag`, `live.feedback` and `live.end`. Most gestures are proved by comparing
  the preview with what their controller drew.
- End to end, on the production build with two browser contexts: `live.drag#move`, then the release.

## Risks / Trade-offs

- **A connection that just goes silent leaves its pieces where they were last seen** for up to 15 seconds, until the ping
  fails. → Accepted: it is the same for "connected" in the list of players.
- **A modified page can show the others nonsense**, such as units off the table. → It changes nothing in the game, carries
  the player's name, and ends with their connection. IDs and numbers are checked, and a message is at most 1 MB.
- **Nothing limits how often a modified page sends.** → Accepted, as for steps. Each watcher has at most one waiting.
- **After one's own release of a contested unit**, one's table can draw the other player's drag for a moment, until their
  table hears of the step. → Accepted: it lasts one round trip, and only when two people hold the same unit.
- **Grabbing a unit again before its first move became a step** shows its ghost on the other tables at the older place until
  the step arrives. → Accepted: usually a fraction of a second, and the unit itself is drawn right.
- **Players see moves that are only being considered.** → That is the point, as at a real table.

## Migration Plan

Nothing is stored, so there is no migration. During a release, old pages ignore the new event and send none.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. In another terminal, run `yarn seed`.
2. Sign in as `ana@example.com` (password `password1234`), choose "Play online", create a Triumph! game, and click "Open
   table". Copy the invite link from the game's page.
3. Open the link in a private window, sign in as `bo@example.com` (same password), join, and open the table. Put the windows
   side by side.
4. As Ana, add a unit and drag it slowly. Bo's table shows it moving, with its ghost, the line and "Ana" with the distance.
   Press Escape: it goes back on both. Drag it again and release: it stays on both.
5. Wheel it, turn it, and drag a token and a terrain piece. Set Bo's units to Centimetres, and drag again.
6. Hold a unit as Ana and close the window: it goes back on Bo's table.
