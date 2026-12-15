# Roadmap

Fuzzy on purpose: ordered by what to spec next. Only **Now** needs to be sharp enough for
`/intent`. Kept by hand: add the change ID when you spec an item, and move it to **Done** when
you merge its archive PR.

## Vision

A web app for playing miniature wargames on a 3D table, built for wargames rather than as a
generic tabletop. You install nothing, and it's played on desktop.

- **Game-agnostic core.** Tables, bases, units, measuring, markers and terrain work for any
  game. Game systems add facilities through **data packs**: base sizes, unit types, measuring
  conventions, movement tools and list importers. Packs for Warhammer: The Old World, Triumph!,
  and OPR's Age of Fantasy and Grimdark Future come first; anyone can contribute others (Age of
  Sigmar, 40k, …).
- **Three kinds of unit:**
  - single stands (OPR);
  - regiments of bases in ranks and files, moved as one block (The Old World);
  - multi-model elements (Triumph!).
- **3D from the start,** with placeholder models (bases, simple shapes) until real models are
  sourced.
- **Multiplayer:** local first, then networked peer to peer. The server stays light: static
  files plus signalling, one Docker container in the homelab.
- **AI opponents last,** one per game system.
- **Lists** are built in other apps (New Recruit, the Triumph! army builder) and imported from
  their text exports.
- **Closest reference:** warhall.eu, with tools to move, pivot and wheel units, remove stands,
  and place deployment zones, objectives and terrain.
- **Licensing:** packs carry game mechanics (base sizes, movement values), not copyrighted
  rules text or art.

## Now

- **Walking skeleton: a 3D table** (`table-walking-skeleton`). One command opens a 3D table of a given size (e.g. 6 × 4
  ft) that you can orbit, pan and zoom, and one generic stand you can drag across it. The same
  build runs as a Docker image.
  - Decides the stack, the package layout (core / renderer / app / server) and how
    rendering is tested.
  - Sets the core architecture: a pure state, changed only through commands.

## Next: a solo sandbox

Ordered so that a solo OPR game (single stands, a ruler, dice) is playable as early as
possible, before regiments.

- **Stands on the table** (`stands-on-the-table`). Several stands; select, move and rotate them; round and oval bases;
  stands can't overlap. No units yet. Rotation brings in the reviewed deterministic sin/cos
  module in `core` that every later movement tool depends on.
- **Measuring** (`measuring`). A ruler between points and between base edges, in inches or centimetres. The
  game decides which (Triumph! measures in base widths). Needs only bases and rotation, so it
  can be specced and built alongside units.
- **Units and formations.** A game-agnostic unit model: a top-level `units` list referencing
  stands, with a tagged `formation` covering single stands, ranks and files (close order) and
  skirmish (round bases, coherency). A unit moves and rotates as one block. Decides whether a
  stand can exist outside a unit.
- **Undo, redo, save and load.** Every change is a command in a log; the game saves to a file
  and loads from one.

## Later

**Wargame movement tools**
- Regiment moves: advance, pivot, wheel (showing the distance wheeled), reform, and remove
  stands or models. Geometry over the formation model, so it follows units.
- A ghost of where a unit started, and the distance it moved.
- Markers and table setup: objectives, deployment zones, status tokens, table size presets.
- Dice: roll pools and keep a shared log.
- Terrain: woods, hills, buildings and rivers as footprints, then line of sight (needs
  terrain footprints and heights first).
- Arcs and templates: a generic arc from a base edge may sit with measuring; game-specific
  templates (blasts, breath weapons) come through data packs.

**Local multiplayer**
- Two sides on one screen: ownership of units, whose turn it is, a round counter, and a
  camera per side.

**Data packs and lists**
- A versioned pack format, validated by a schema and loaded at runtime.
- The first packs: OPR (Age of Fantasy, including Regiments, and Grimdark Future), Triumph!,
  The Old World.
- List import: a generic text format, then New Recruit exports, then the Triumph! army
  builder.
- How to contribute a pack.

**Networked multiplayer**
- P2P over WebRTC, with one peer as host. Players join through a link or code.
- A light server for signalling (with TURN only if NAT traversal needs it), deployed to the
  homelab.
- Reconnecting and catching up from the command log; spectators.

**Polish**
- Placeholder models, then sourced ones (CC0 packs, user uploads).
- Scenarios and missions, and replays from the command log.

**AI**
- A bot is just a player that issues commands.
- One AI per system, starting with whichever system has the simplest rules to automate
  (OPR publishes solo rules).

## Done

<!-- - Change title (change-id, #epic) -->
