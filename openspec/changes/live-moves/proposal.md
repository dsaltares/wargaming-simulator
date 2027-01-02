# Proposal

## Why

At a shared table the other players see a move only once it is released: a unit jumps from one place to another. Around
a real table you watch your opponent's hand, and talk about the move before it is made.

## What Changes

- **Drags, turns and wheels show on every other table while they happen**, for stands, loose tokens and terrain. The
  pieces themselves move, as on the screen of whoever moves them.
- **Who, and how far.** A label beside the piece has the player's username. Moves and wheels also show the ghosts where
  the stands started, the line or arc, and the distance in the watcher's own units.
- **Nothing counts before the release.** A preview isn't stored, and can't be undone. Escape, a lost connection or a
  closed tab puts the pieces back on every screen.
- **Nobody is locked out.** Two players can drag the same unit. Each sees their own drag, and the first release wins, as
  today.

## Out of scope

- Moving anyone's camera, starting it behind a player's own edge, and a "look here" ping. The roadmap had them here; they
  are dropped.
- Showing other players' selections, measurements, pointers, open dialogs, or a river or road being drawn.
- Turns with Q and E, which are applied at once and already show.
- Hiding one's own drags from the others.
- Solo play at `/play`, which doesn't change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `shared-table`: new requirements for what other tables show during a drag, how it ends, and who may send and see it.
  No existing requirement changes.

## Impact

- `packages/core`: the shape of a preview.
- `packages/server`: passes previews on, in memory. No migration and no new dependency.
- `packages/app`: the drag and turn controllers publish what they draw, and the 3D view draws what the others publish.
- `docs/roadmap.md`: `live-moves` loses the camera and the ping.
