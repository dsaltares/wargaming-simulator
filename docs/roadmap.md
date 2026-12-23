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
  copyrighted rules text, stats or art, apart from the MIT-licensed Triumph! flats. Special
  rules link to the game's online rules index, and stats come from the imported list where its
  export carries them. **Content packs** hold what can't be published (Triumph! stats, rules
  text to show inline). They live outside this repo, in a private one, and the server loads them
  at runtime; the app shows their text inline when one is installed and falls back to links when
  not.

## Now: Triumph! as the first game pack

The sandbox is taking its first real game. The pack, its troops, camps and terrain, and players with
factions are built. Two changes are left, and the second needs the first.

### Triumph! terrain wizard (`triumph-terrain-wizard`)

The dice for topography, tactical advantage and terrain, choosing or auto-picking the pieces, and
terrain cards to place them by. **The spec is merged** and is being built.

### Triumph! setup (`triumph-setup`)

From two factions to two armies ready for the first turn: the factions fill in the terrain wizard, and
a card then guides both players through the rulebook's deployment order. **The spec is written.** Merge
it once `triumph-terrain-wizard` is archived, then run `/breakdown triumph-setup`.

## Next: finish the solo sandbox

- **Deployment drawing** (`deployment-drawing`). Draw your own zones and lines, edit them, and
  see their distance from the table edge.

## Later

**Game packs**
- Loading and validating packs at runtime, and choosing an edition when creating a game. Each later engine strategy (dice, line of sight,
  turns, terrain setup) adds the pack fields that select and tune it.
- Content packs: loading private packs from the server's disk, layered over the public pack
  of the same game.
- The next packs, one change each: OPR (Age of Fantasy, including Regiments, and Grimdark
  Future), The Old World, Warhammer Armies Project.
- Deployment types per game, each with its mat size and its deployment aids placed for you:
  The Old World's pitched battle, close encounter and the rest, Triumph!'s, OPR's.
- Dice per game: The Old World and Warhammer Armies Project add D3, the Scatter die and the
  Artillery die; Triumph! uses D6 only.
- How to contribute a pack.

**List import** (one change per source)
- Army Forge (OPR), New Recruit (The Old World, Warhammer Armies Project), the Triumph! army
  builder. Importing a list spawns every unit on its side, with the right bases and
  formation, ready to deploy.
- A reserve: a panel of each player's units that aren't on the table yet, saved with the game. An
  imported army starts there, and so do troops held back for a Triumph! flank march. It is a panel and
  not a second surface, because every stand on the table has a position.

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
- Movement feedback (`movement-feedback`, #147)
- Undo, redo, save and load (`undo-redo`, #153)
- Box select (`box-select`, #189)
- Dice (`dice`, #177)
- Table mat (`table-mat`, #199)
- Terrain (`terrain`, #204)
- Wheeling (`wheeling`, #266)
- Tokens (`tokens`, #272)
- Wheeling feedback (`wheeling-feedback`, #302)
- Toolbar redesign (`toolbar-redesign`, #315)
- Contact snapping (`contact-snapping`, #324)
- Loose tokens (`loose-tokens`, #350)
- Block moves (`block-moves`, #363)
- Reform and casualties (`reform-casualties`, #382)
- Table setup (`table-setup`, #390)
- Copy and paste (`copy-paste`, #411)
- Game packs: Generic and Triumph! (`game-packs`, #427)
- Triumph! troops: types, generals and art (`triumph-troops`, #450)
- Triumph! camps (`triumph-camps`, #465)
- Triumph! terrain (`triumph-terrain`, #477)
- Players and factions (`players-factions`, #499)
