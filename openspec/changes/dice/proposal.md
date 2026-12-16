# Proposal

## Why

Every game we target is played with dice, and the solo sandbox can't be played without them.
The Old World and Warhammer Armies Project need the D6, the D3, the Artillery die and the
Scatter die. OPR and Triumph! need only the D6. Rolls have to be part of the game's log, so a
saved game, a replay and, later, the other player in an online game see exactly the same
result. That rules out reading the result from a physics simulation: the result is drawn first
and the dice are animated onto it.

## What Changes

- **Four dice.** D6, D3 (a D6 marked 1, 1, 2, 2, 3, 3), the Artillery die (2, 4, 6, 8, 10,
  Misfire) and the Scatter die (four arrows and two Hit!, each with an arrow, so every Scatter
  result has a heading on the table). Each is a six-sided cube described by data: faces, labels
  and values. Game packs don't exist yet, so every die is available. Packs will narrow the
  choice later.
- **Rolls are commands.** `dice.roll` carries the drawn faces (and Scatter headings), so
  applying it is deterministic. `dice.reroll` rerolls the latest roll's failed or successful
  D6s against its target, carrying the new faces. The game state gains `rolls`, the roll log.
  Rolls are ordinary steps in the history: undo removes one, redo brings back the same result,
  and they are saved, loaded and autosaved with the game.
- **Results are drawn fairly** in the app from the browser's cryptographic random source,
  without modulo bias, before the command is sent.
- **A dice panel.** A "Dice" toolbar button opens a panel on the right. You set a count for
  each kind (up to 50 dice in a roll) and an optional target (2+ to 6+, for D6s), then press
  "Roll". The panel shows the latest roll: successes against the target, the count of each
  face, the total of the D6s and D3s, each Artillery result and each Scatter result with its
  heading. "Reroll failed", "Reroll successes" and "Roll again" act on the latest roll. Below
  sits the roll log for this game, newest first.
- **A dice tray in the 3D scene.** It sits just off the table's near (south) edge. Dice tumble
  into it on a scripted animation, with no physics, and come to rest showing the drawn faces.
  The Scatter arrow points along its heading. The animation depends only on the command, so it
  always looks the same. A reroll tumbles only the rerolled dice. Failed dice are dimmed. Undo,
  redo and loading put the dice straight at rest. "Look at dice" turns the camera to the tray.
- Saved games and autosaves from before this change still load, with an empty roll log.

## Out of scope

- Polyhedral dice (D4, D8, D10, D12, D20), and custom dice from game packs.
- Game-specific roll modes: 3D6 drop lowest, indirect fire (Scatter minus BS), Misfire tables,
  Leadership tests that compare against a value.
- Rerolling chosen dice, rerolling a given face (such as 1s), and a cap on rerolling a reroll.
- Physics, sound, a thrown-by-hand gesture, and choosing the tray's place.
- Stopping undo of rolls in online play, and rolling on the server: both come with online play.
- Notes or labels on a roll, and keyboard shortcuts for the panel.

## Capabilities

### New Capabilities

- `dice`: the dice, rolls and rerolls as commands and game state, fair drawing, the dice
  panel, the roll log, the 3D tray and its animation, and "Look at dice".

### Modified Capabilities

- `game-state`: `state.model` gains the `rolls` field, and its example and
  `state.remove-stands#all` change text. `state.command-model` adds the dice commands.
- `game-files`: the `file.format#example` text gains `"rolls":[]`.
- `app-shell`: the toolbar gains "Dice" after "Range".

## Impact

- `packages/core`: new `model/dice.ts` (the dice, faces and the roll schema), new commands
  `dice-roll` and `dice-reroll`, `GameStateSchema` gains `rolls` (read as empty when missing),
  and the roll summary text.
- `packages/app`: fair drawing behind an injected random source, the dice panel and its
  store, the tray and die meshes with their animation, "Look at dice", the toolbar and the
  test bridge.
- Existing tests that compare exact state or file text (`state.model#example`,
  `state.remove-stands#all`, `file.format#example`, `autosave.storage#format`) or the toolbar
  order (`shell.toolbar#measure-controls`).
- `docs/roadmap.md`: the Dice item gets the change ID and covers all four dice.
