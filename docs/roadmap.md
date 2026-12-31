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
- **Online play through a light server.** A signed-in player creates a game, optionally with a
  password, and others join it. The server validates every command with `core`, stores the
  command log and sends it to the players. A dropped player rejoins and catches up from the
  log. Stored logs make every game rewatchable. Still one Docker container in the homelab,
  now with a database volume. Solo play needs no account.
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

## Now

### Better lighting (`better-lighting`, #614)

Sun, shadows, a sky per mat and bounced light. Being built.

### Homelab release (`homelab-release`)

The app at https://wargaming.saltares.dev, updated on every merge to `main`. Specced.

## Next: online play

Two people play a whole game from their own computers. One change each, in this order; you can play a
friend once `shared-table` is done, with one player driving the Triumph! wizard.

1. **Accounts** (`accounts`). A database on a volume, sign-up with email and password, email
   confirmation, password reset, a public username, and deleting an account. Brings the pages'
   router and tRPC.
2. **Google sign-in** (`google-sign-in`). Sign in with Google, and link or unlink it from an account.
3. **Game lobby** (`game-lobby`). Create a game, list the open ones, join, leave, and "My games". HTML
   pages only: the 3D table isn't loaded. Games nobody joins are cleaned up.
4. **Shared table** (`shared-table`). Everyone in a game sees every command as it is applied. The server
   orders, validates and stores them, with who did what. Shows who is connected; a dropped connection or
   a server restart loses nothing, so a game can go on another day. Before its `/intent`, a throwaway
   spike: resuming and drag traffic over tRPC's WebSocket.
5. **Server dice** (`server-dice`). The server draws the faces. Today the browser draws them and sends
   them in the command.
6. **Live moves** (`live-moves`). Drags and wheels show on the other screens while they happen. Each
   player's camera starts behind their own edge, and a ping says "look here".
7. **Shared setup** (`shared-setup`). A room, still HTML, where each player picks a faction, imports
   their own list and says they are ready. Then the table opens and both follow the same Triumph! wizard:
   its state is in one player's dialog today, and has to be shared, with a player for each step.
8. **Finished games** (`finished-games`). Conceding, results, abandoned games and the list of past ones.
9. **Replays** (`replays`). Rewatch a past game command by command.
10. **Turns** (`turns`). Turn tracking per game, from the pack: rounds and player turns (The Old World,
    Triumph!) or alternating activations (OPR). Replays can jump turn by turn.
11. **Battle reports** (`battle-reports`). A screenshot of the table at the end of each turn and, at the
    end, which units of each imported list were destroyed.

### Decided

- **Sign-in** is by email and password or Google, with Better Auth, set up as in Triumph! Army Builder
  (SQLite, Kysely, Resend). No one-time passwords. The username is only the public name, so that a
  password can always be reset by email.
- **A deleted account** leaves its shared games and replays to the other players, and shows as "Deleted
  player" in them. Its email address and username are free at once.
- **Creating a game** asks for the game system, public or private, and a password if private. The pack
  sets the most players: 2 for Triumph!, up to 8 for Generic.
- **Private games are listed,** with a lock. An invite link lets a friend in without the password.
- **Anyone can move anything.** Players agree by voice in another app, so the server checks that a
  command is valid, not whose units it moves.
- **Anyone can undo or redo anything,** dice included, in the one history a game has today. The log says
  who undid what, two presses at once undo one step, and undone commands are stored but not replayed.
- **Army lists are open** once both players are ready. Nothing in a game is hidden from a player.
- **Each player has their own camera.** Nobody else moves it.
- **Previews aren't commands.** A drag is sent many times a second over the WebSocket and never stored;
  only the move at its end is in the log, and a replay animates from it.
- **Stack:** Hono and Vite stay. Next.js was rejected: it has no stable WebSocket support when
  self-hosted, so it would need a custom server, and the pages gain little from server rendering.
- **tRPC** carries client-server state: over HTTP with TanStack Query for the pages, and over a
  WebSocket for the live game, whose subscription feeds the existing game store. Better Auth and
  `/api/health` keep plain routes. `app` imports only the router's type from `server`. Stored logs and
  game files still go through core's codec.

### To settle in `/intent`

- `google-sign-in`: its migration is the first to run on real accounts, so the release has to copy the
  database first, as the Triumph! Army Builder's does.
- `shared-table`: how old logs keep replaying the same after `core` changes (snapshots or versioned
  commands). Also `players.set`, which replaces the whole list, so two people editing at once would
  overwrite each other.
- `shared-setup`: which player owns each step of the wizard.

## Later

**Solo sandbox**
- **Deployment drawing** (`deployment-drawing`). Draw your own zones and lines, edit them, and
  see their distance from the table edge.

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
- Army Forge (OPR), New Recruit (The Old World, Warhammer Armies Project). Importing a list puts every
  unit in its player's reserve, with the right bases and formation, ready to deploy, as the Triumph!
  army builder's lists do.

**Unit info**
- Clicking a unit shows its stats and special rules. A rule's text shows inline when a
  content pack has it, and otherwise links to the game's rules index (The Old World and
  Warhammer Armies Project have online ones). Stats come from the imported list, or from a
  content pack for Triumph!.

**Online play**
- Spectators.
- Text chat, and blocking players, if strangers start to meet in the lobby.
- Picking a list from a Triumph! Army Builder account instead of pasting it.
- A load test of the homelab container (simulated games over WebSockets) that states how
  many concurrent games it holds, so the limit is measured, not guessed.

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
- Triumph! terrain wizard (`triumph-terrain-wizard`, #524)
- Triumph! setup (`triumph-setup`, #549)
- Triumph! card edges (`triumph-card-edges`, #572)
- Triumph! list import (`triumph-list-import`, #574)
- Triumph! casualties (`triumph-casualties`, #607)
