# Roadmap

Fuzzy on purpose: ordered by what to spec next. Only **Now** needs to be sharp enough for
`/intent`. Kept by hand: add the change ID when you spec an item, and move it to **Done** when
you merge its archive PR.

## Vision

A web app for playing miniature wargames on a 3D table, built for wargames rather than as a
generic tabletop. You install nothing, and it's played on desktop.

- **Game-agnostic core.** Tables, bases, units, measuring, dice, tokens and terrain work for
  any game. The engine implements every variation the supported games need (line-of-sight
  models, turn structures, dice, terrain setup procedures, list formats), and **game packs**
  are data that pick a strategy and tune it: base sizes, unit types, deployment types and mat
  sizes, which dice, which line of sight, which turn structure, terrain setup tables, unit
  info and which list importers. A pack holds no code, so it can be validated by a schema and
  loaded at runtime.
- **Game systems,** each a pack, with editions side by side where a game has them:
  Warhammer: The Old World, Warhammer Armies Project (more than one version), Triumph!, and
  OPR's Age of Fantasy and Grimdark Future. Others (Age of Sigmar, 40k, …) can follow.
- **Three kinds of unit:**
  - single stands (OPR);
  - regiments of bases in ranks and files, moved as one block (The Old World, Warhammer
    Armies Project);
  - multi-model elements moved in blocks of elements in contact (Triumph!).
- **3D from the start,** with placeholder models (bases, simple shapes) until real models are
  sourced.
- **Online play through a light server.** A player creates a game, optionally with a
  password, and another joins it. The server validates every command with `core`, stores the
  command log and sends it to the players. A dropped player rejoins and catches up from the
  log. Stored logs make every game rewatchable. Still one Docker container in the homelab,
  now with a database volume.
- **AI opponents last,** one per game system.
- **Lists** are built in other apps (New Recruit, Army Forge, the Triumph! army builder) and
  imported, which spawns the army's units on the table.
- **Closest reference:** warhall.eu, with tools to move, pivot and wheel units, remove stands,
  place deployment zones, objectives and terrain, and a battle report of screenshots and
  casualties.
- **Licensing:** packs in this repo carry game mechanics (base sizes, movement values), not
  copyrighted rules text, stats or art. Special rules link to the game's online rules index,
  and stats come from the imported list where its export carries them. **Content packs**
  hold what can't be published (Triumph! stats, rules text to show inline). They live outside
  this repo, in a private one, and the server loads them at runtime; the app shows their text
  inline when one is installed and falls back to links when not.

## Now

- **Movement feedback** (`movement-feedback`). While moving, a ghost marks where the unit
  started and a line and label show the distance moved. Holding Shift while dragging keeps the
  move straight ahead or back along the grabbed unit's facing.
- **Undo, redo, save and load** (`undo-redo`). Every change is a step in a history the player
  can undo and redo. The game saves to a file with its whole history, loads from one, and is
  autosaved in the browser. The log is what online play, replays and battle reports build on.

- **Table mat** (`table-mat`). Pick the table's mat from seven tileable CC0 textures (grass,
  grass and dirt, forest floor, wasteland, desert, snow, volcanic). The mat is game state, so
  it is undoable and saved with the game.

- **Terrain** (`terrain`). A terrain mode and an "Add terrain" gallery of 33 kinds in four
  themes (Nature, Medieval, Fantasy, Futuristic): sized areas (hills, woods, fields, rough
  ground, outcrops, ponds), drawn paths (rivers, roads, fences, hedges, walls) and CC0 models.
  Pieces are selected, moved, turned, resized and deleted like stands, may hang off the table
  edge for edge pieces, and hills tilt the stands on them.

## Next: a solo sandbox

The MVP: a solo game of any of the first systems, played by hand. Regiment and block moves
are part of it, because The Old World, Warhammer Armies Project and Triumph! can't be played
without them.

- **Box select.** Left-drag on empty table draws a selection box. (Shift+click and moving
  every selected unit as one group already exist.)
- **Wheeling.** Wheel a unit from handles at its front corners, showing the distance the
  outer corner travels.
- **Block moves.** Wheel a block of several units as one.
- **Pivot, reform and casualties.** Pivot and reform a regiment, and remove casualties
  (stands or models).
- **Contact snapping.** A moved unit snaps into contact front to front, side to side or back
  to back with another, aligned edge to edge. Triumph! moves blocks of elements in contact;
  it also helps charges and deployment.
- **Dice.** Roll a pool of D6 from a dice tray and keep a roll log. Dice are 3D but use no
  physics: the result is drawn first, and a scripted tumble lands on it, so every player and
  every replay sees the same roll. A die is data (faces, labels, art), so packs can add their
  own later. A roll is a command, so it goes in the log.
- **Tokens.** Objective and status tokens from a small generic set. A token sits on the table
  or attaches to a unit and moves with it.
- **Table setup.** Table size presets, and deployment aids you draw yourself: lines and zones,
  with their distance from the table edge shown.

## Later

**Game packs**
- The pack format: its data schema, loading and validating packs at runtime, and choosing a
  game (and edition) when creating a game. Each later engine strategy (dice, line of sight,
  turns, terrain setup) adds the pack fields that select and tune it.
- Content packs: loading private packs from the server's disk, layered over the public pack
  of the same game.
- The first packs, one change each: OPR (Age of Fantasy, including Regiments, and Grimdark
  Future), The Old World, Warhammer Armies Project, Triumph!.
- Sides: who owns which units, and the army each side brings.
- Deployment types per game, each with its mat size and its deployment aids placed for you:
  The Old World's pitched battle, close encounter and the rest, Triumph!'s, OPR's.
- Dice per game: The Old World and Warhammer Armies Project add D3, the Scatter die and the
  Artillery die; Triumph! uses D6 only.
- How to contribute a pack.

**List import** (one change per source)
- Army Forge (OPR), New Recruit (The Old World, Warhammer Armies Project), the Triumph! army
  builder. Importing a list spawns every unit on its side, with the right bases and
  formation, ready to deploy.

**Unit info**
- Clicking a unit shows its stats and special rules. A rule's text shows inline when a
  content pack has it, and otherwise links to the game's rules index (The Old World and
  Warhammer Armies Project have online ones). Stats come from the imported list, or from a
  content pack for Triumph!.

**Online play**
- Creating a game, optionally with a password, and joining it from a lobby or a link.
- The server keeps each game's command log, validates every command with `core` and sends
  it to the players. Dice are rolled on the server.
- A dropped player rejoins and catches up from the log. Spectators.
- A load test of the homelab container (simulated games over WebSockets) that states how
  many concurrent games it holds, so the limit is measured, not guessed.

**Turns and battle reports**
- Turn tracking per game: rounds and player turns (The Old World, Triumph!) or alternating
  activations (OPR), from the pack.
- A screenshot of the table at the end of each turn.
- A battle report: the turn-by-turn screenshots and, at the end, which units of each imported
  list were destroyed.

**Replays**
- The list of a player's past games on the server.
- Rewatching a game command by command, or jumping turn by turn.

**Line of sight**
- Arcs and templates: a generic arc from a base edge may sit with measuring; game-specific
  templates (blasts, breath weapons) come through packs.
- Selecting a unit shows what it can see. The core offers line-of-sight models (an arc from
  the front edge, blocking by unit and terrain footprints, blocking by height), and each pack
  picks and tunes one.

**More terrain**
- More themes for the gallery: fields and farms, mountains, elven and other fantasy
  structures, real-world historical buildings.
- Terrain setup procedures: the engine runs a table-driven procedure (dice rolls against
  tables, piece sizes, placement zones) that a pack fills in. Triumph! comes first: from the
  two armies' home topographies and the dice rolls, it picks the terrain and places pieces of
  the right size in the right places.

**Polish**
- Placeholder models, then sourced ones (CC0 packs, user uploads).
- Thematic tokens per game.
- Scenarios and missions: objectives and special rules placed with the deployment.

**AI**
- A bot is just a player that issues commands.
- One AI per system, starting with whichever system has the simplest rules to automate
  (OPR publishes solo rules).

## Done

<!-- - Change title (change-id, #epic) -->
- Walking skeleton: a 3D table (`table-walking-skeleton`, #5)
- Stands on the table (`stands-on-the-table`, #41)
- Measuring: ruler, range ring and units (`measuring`, #78)
- Units and formations (`units-and-formations`, #96)
- Regiment composition (`regiment-composition`, #127)
