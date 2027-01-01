import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type Player, withPlayer, withPlayers } from "@wargaming/core/model/players.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import {
  NEW_GAME_STAND_ID,
  NEW_GAME_UNIT_ID,
  newGame,
  okState,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import type { Troop } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import {
  adaptedCopies,
  copySelection,
  encodeClipboard,
  pastePlan,
  readClipboard,
  usableClipboard,
} from "#/logic/clipboard.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import {
  CLIPBOARD_KEY,
  type ClipboardStorage,
  createClipboardStore,
  memoryStorage,
} from "#/renderer/clipboard-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { createLastPlayerStore } from "#/renderer/last-player-store.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { createSelectionStore, followGame as followSelection } from "#/renderer/selection-store.ts";
import {
  createTerrainStore,
  followGame as followTerrain,
  selectAllPieces,
} from "#/renderer/terrain-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { createAppStore } from "#/shell/app-store.ts";
import {
  type ClipboardStores,
  copySelected,
  cutSelected,
  pasteClipboard,
} from "#/shell/clipboard.ts";
import { newGame as startNewGame } from "#/shell/game-actions.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };

const id = (name: string): EntityId => name.padEnd(21, "X");

/** IDs "New1XXX…", "New2XXX…", … in turn. */
function newIds(): () => EntityId {
  let next = 0;
  return () => {
    next += 1;
    return id(`New${next}`);
  };
}

function units(ids: readonly EntityId[]): Selection {
  return { kind: "units", ids };
}

function copied(game: GameState, selection: Selection): TablePasteArgs {
  const copy = copySelection(game, selection, [], { terrainMode: false });
  if (copy === null) {
    throw new Error("expected something copied");
  }
  return copy;
}

function planned(game: GameState, clipboard: TablePasteArgs, x: number, y: number) {
  const plan = pastePlan(game, clipboard, { x, y }, { newId: newIds() });
  if (plan === "no-room") {
    throw new Error("expected a paste");
  }
  const result = applyCommand(game, { type: "table.paste", args: plan });
  expect(result.ok).toBe(true);
  return plan;
}

/** The game after the clipboard, adapted to it, is pasted about (0, 200). */
function pastedInto(
  game: GameState,
  clipboard: TablePasteArgs,
  newId: () => EntityId = newIds(),
): GameState {
  const plan = pastePlan(game, adaptedCopies(game, clipboard), { x: 0, y: 200 }, { newId });
  if (plan === "no-room") {
    throw new Error("expected a paste");
  }
  return okState(applyCommand(game, { type: "table.paste", args: plan }));
}

/** One one-stand skirmish unit per name, the stands 100 mm apart along y = 0. */
function gameWithUnitsNamed(...names: string[]): GameState {
  return tableWithUnits(
    ...names.map((name, i) => {
      const stand = standAt(id(`S${i}`), SQUARE_25, i * 100 - 300);
      return { unit: unitOf(id(`U${i}`), [stand.id], undefined, name), stands: [stand] };
    }),
  );
}

function objective(name: string, number: number, x: number): LooseToken {
  return { id: id(name), kind: "objective", position: { x, y: 300 }, number };
}

function house(name: string, x: number, y = 0): TerrainPiece {
  return { id: id(name), kind: "house", position: { x, y }, facing: 0, size: { type: "model" } };
}

/** "Skinks": chain 50, spread 100, 2 pinned tokens, round stands S1 (1 wound), S2 and S3. */
function skinks(): GameState {
  const stands: Stand[] = [
    { ...standAt(id("S1"), ROUND_25, 0), wounds: 1 },
    standAt(id("S2"), ROUND_25, 50),
    standAt(id("S3"), ROUND_25, 100),
  ];
  const unit: Unit = {
    ...unitOf(
      id("Skinks"),
      stands.map((stand) => stand.id),
      { type: "skirmish", chain: 50, spread: 100 },
      "Skinks",
    ),
    tokens: [{ kind: "pinned", count: 2 }],
  };
  return tableWithUnits({ unit, stands });
}

describe("readClipboard and encodeClipboard", () => {
  const paste = copied(newGame(), units([NEW_GAME_UNIT_ID]));
  const generic = { game: "generic", paste } as const;
  const triumph = { game: "triumph", paste } as const;

  it("[clip.storage#format] encodes the new game's unit as the stored text", () => {
    expect(encodeClipboard(generic)).toBe(
      '{"format":"wargaming-clipboard","version":1,"paste":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}]}],"terrain":[],"looseTokens":[]}}',
    );
  });

  it('writes "game":"triumph" before paste for a Triumph! copy', () => {
    expect(encodeClipboard(triumph)).toBe(
      encodeClipboard(generic).replace('"version":1,', '"version":1,"game":"triumph",'),
    );
  });

  it("reads back what it encodes, with its pack", () => {
    expect(readClipboard(encodeClipboard(generic))).toEqual(generic);
    expect(readClipboard(encodeClipboard(triumph))).toEqual(triumph);
  });

  it("[clip.storage#garbage] reads a missing, non-JSON, wrong-shaped or other-version value as empty", () => {
    const text = encodeClipboard(generic);
    const otherGame = text.replace('"version":1,', '"version":1,"game":"generic",');
    for (const stored of [
      null,
      "nonsense",
      "{}",
      text.replace('"version":1', '"version":2'),
      otherGame,
    ]) {
      expect(readClipboard(stored)).toBeNull();
    }
  });

  it("[clip.storage#garbage] a store over another version's clipboard starts empty", () => {
    const storage = memoryStorage();
    storage.setItem(CLIPBOARD_KEY, encodeClipboard(generic).replace('"version":1', '"version":2'));

    expect(createClipboardStore(storage).getState().contents).toBeNull();
  });
});

describe("usableClipboard", () => {
  const paste = copied(newGame(), units([NEW_GAME_UNIT_ID]));
  const triumphGame: GameState = { ...newGame(), game: "triumph" };

  it("[pack.clipboard#other-pack] gives nothing for a copy from the other pack", () => {
    expect(usableClipboard({ game: "generic", paste }, triumphGame)).toBeNull();
    expect(usableClipboard({ game: "triumph", paste }, newGame())).toBeNull();
  });

  it("[pack.clipboard#same-pack] gives the copies in a game of their own pack", () => {
    expect(usableClipboard({ game: "triumph", paste }, triumphGame)).toBe(paste);
    expect(usableClipboard({ game: "generic", paste }, newGame())).toBe(paste);
  });

  it("[pack.clipboard#same-pack] Spears copied in Triumph! paste into a new Triumph! game", () => {
    const stand = standAt(id("SpearsStand"), { shape: "rect", width: 40, depth: 15 }, 0);
    const spears = unitOf(id("Spears"), [stand.id], undefined, "Spears");
    const store = createAppStore({
      ...tableWithUnits({ unit: spears, stands: [stand] }),
      game: "triumph",
    });
    const storage = memoryStorage();
    const stores: ClipboardStores = {
      store,
      selection: createSelectionStore(units([spears.id])),
      terrain: createTerrainStore(),
      clipboard: createClipboardStore(storage),
      measure: createMeasureStore(store.getState),
    };

    expect(copySelected(stores)).toBe("copied");
    expect(storage.getItem(CLIPBOARD_KEY)).toContain('"version":1,"game":"triumph","paste"');
    store.replace(newGameFor(PACKS.triumph, newIds()));
    expect(store.getState().units).toEqual([]);

    expect(pasteClipboard(stores, { x: 0, y: 0 })).toBe("pasted");
    expect(store.getState().units.map(({ name }) => name)).toEqual(["Spears"]);
  });

  it("gives nothing for an empty clipboard", () => {
    expect(usableClipboard(null, newGame())).toBeNull();
  });
});

describe("copySelection", () => {
  it("copies the selected units in game order, each with its stands", () => {
    const game = gameWithUnitsNamed("A", "B", "C");
    const [a, , c] = game.units;
    const copy = copied(game, units([id("U2"), id("U0")]));
    expect(copy).toEqual({
      units: [
        { unit: a, stands: [game.stands[0]] },
        { unit: c, stands: [game.stands[2]] },
      ],
      terrain: [],
      looseTokens: [],
    });
  });

  it("copies the selected loose tokens in list order", () => {
    const tokens = [objective("O1", 1, 0), objective("O2", 2, 100), objective("O3", 3, 200)];
    const game = { ...newGame(), looseTokens: tokens };
    const copy = copySelection(game, { kind: "loose", ids: [id("O3"), id("O1")] }, [], {
      terrainMode: false,
    });
    expect(copy).toEqual({ units: [], terrain: [], looseTokens: [tokens[0], tokens[2]] });
  });

  it("copies the selected pieces in terrain order in terrain mode, whatever else is selected", () => {
    const terrain = [house("H1", 0), house("H2", 300), house("H3", -300)];
    const game = { ...newGame(), terrain };
    const selection = units([NEW_GAME_UNIT_ID]);
    expect(copySelection(game, selection, [id("H3"), id("H1")], { terrainMode: true })).toEqual({
      units: [],
      terrain: [terrain[0], terrain[2]],
      looseTokens: [],
    });
  });

  it("copies nothing with nothing selected, in or out of terrain mode", () => {
    const game = { ...newGame(), terrain: [house("H1", 300)] };
    expect(copySelection(game, NOTHING_SELECTED, [], { terrainMode: false })).toBeNull();
    expect(copySelection(game, units([NEW_GAME_UNIT_ID]), [], { terrainMode: true })).toBeNull();
    expect(
      copySelection(game, { kind: "stands", ids: [id("Gone")] }, [], { terrainMode: false }),
    ).toBeNull();
  });
});

describe("copying single stands", () => {
  it("[clip.stands#skinks] S3 and S1 of Skinks paste as Skinks 2 about (0, 300)", () => {
    const game = skinks();
    const copy = copied(game, { kind: "stands", ids: [id("S3"), id("S1")] });
    const plan = planned(game, copy, 0, 300);
    expect(plan.units).toEqual([
      {
        unit: {
          id: id("New1"),
          name: "Skinks 2",
          formation: { type: "skirmish", chain: 50, spread: 100 },
          standIds: [id("New2"), id("New3")],
        },
        stands: [
          { ...standAt(id("New2"), ROUND_25, 50, 300) },
          { ...standAt(id("New3"), ROUND_25, -50, 300), wounds: 1 },
        ],
      },
    ]);
  });

  it("[clip.stands#regiment] S2 of Spearmen pastes as a skirmish Spearmen 2 with chain 25 and spread 229", () => {
    const regiment = regimentOfSeven();
    const game = {
      ...regiment,
      units: regiment.units.map((unit) => ({ ...unit, name: "Spearmen" })),
    };
    const s2 = game.stands[1];
    const copy = copied(game, { kind: "stands", ids: [REGIMENT_STAND_IDS[1] ?? ""] });
    const [pasted] = planned(game, copy, 0, 300).units;
    expect(pasted?.unit).toEqual({
      id: id("New1"),
      name: "Spearmen 2",
      formation: { type: "skirmish", chain: 25, spread: 229 },
      standIds: [id("New2")],
    });
    expect(pasted?.stands).toEqual([{ ...s2, id: id("New2"), position: { x: 0, y: 300 } }]);
  });

  it("[clip.stands#player] S2 of Player 2's regiment pastes as Player 2's", () => {
    const regiment = regimentOfSeven();
    const game = { ...regiment, units: regiment.units.map((unit) => withPlayer(unit, 2)) };
    const copy = copied(game, { kind: "stands", ids: [REGIMENT_STAND_IDS[1] ?? ""] });
    expect(copy.units[0]?.unit.player).toBe(2);
    expect(pastedInto(game, copy).units[1]?.player).toBe(2);
  });
});

const ANN_AND_BO: Player[] = [
  { seat: 2, name: "Ann", colour: "red" },
  { seat: 1, name: "Bo", colour: "blue" },
];

describe("whose a pasted unit is", () => {
  it("[player.paste#same] Player 2's unit pastes as Player 2's in the same game", () => {
    const base = newGame();
    const game = { ...base, units: base.units.map((unit) => withPlayer(unit, 2)) };
    const pasted = pastedInto(game, copied(game, units([NEW_GAME_UNIT_ID])));
    expect(pasted.units.map(({ player }) => player)).toEqual([2, 2]);
  });

  it("[player.paste#missing] seat 3's unit pastes as Ann's, the first player, in a game of seats 2 and 1", () => {
    const three: Player[] = [...ANN_AND_BO, { seat: 3, name: "Cy", colour: "green" }];
    const base = withPlayers(newGame(), three);
    const copiedFrom = { ...base, units: base.units.map((unit) => withPlayer(unit, 3)) };
    const copy = copied(copiedFrom, units([NEW_GAME_UNIT_ID]));
    const game = withPlayers({ ...newGame(), units: [], stands: [] }, ANN_AND_BO);
    expect(pastedInto(game, copy).units.map(({ player }) => player)).toEqual([2]);
  });

  it("pastes a clipboard stored before players, whose unit has no player, as seat 1's or else the first player's", () => {
    const stored = readClipboard(
      encodeClipboard({ game: "generic", paste: copied(newGame(), units([NEW_GAME_UNIT_ID])) }),
    );
    const copy = stored?.paste ?? { units: [], terrain: [], looseTokens: [] };
    expect(copy.units[0]?.unit).not.toHaveProperty("player");
    expect(pastedInto(newGame(), copy).units[1]).not.toHaveProperty("player");
    const onlySeat2 = withPlayers({ ...newGame(), units: [], stands: [] }, [
      { seat: 2, name: "Ann", colour: "red" },
    ]);
    expect(pastedInto(onlySeat2, copy).units.map(({ player }) => player)).toEqual([2]);
  });
});

/** A Triumph! game whose unit "Knights" has a 40 × 30 mm general's stand at (0, 0). */
function knightsGeneral(): GameState {
  const stand: Stand = {
    ...standAt(id("Knight"), { shape: "rect", width: 40, depth: 30 }, 0),
    troop: { type: "knights", general: true },
  };
  const unit = unitOf(id("Knights"), [stand.id], undefined, "Knights");
  return {
    ...tableWithUnits({ unit, stands: [stand] }),
    table: { width: 960, depth: 640, mat: "grass" },
    game: "triumph",
  };
}

describe("copying troops", () => {
  it("[troop.follow#paste] a moved and turned general pastes as an ordinary stand named Knights 2", () => {
    const moves: Command[] = [
      { type: "units.move", args: { unitIds: [id("Knights")], by: { x: 100, y: 0 } } },
      { type: "unit.rotate", args: { unitId: id("Knights"), facing: 900 } },
    ];
    const game = moves.reduce(
      (state, command) => okState(applyCommand(state, command)),
      knightsGeneral(),
    );
    const pasted = pastedInto(game, copied(game, units([id("Knights")])));

    expect(pasted.stands.map(({ troop }) => troop)).toEqual([
      { type: "knights", general: true },
      { type: "knights" },
    ]);
    expect(pasted.stands[0]).toMatchObject({ position: { x: 100, y: 0 }, facing: 900 });
    expect(pasted.units.map(({ name }) => name)).toEqual(["Knights", "Knights 2"]);
  });

  it("keeps what the stand keeps of its list, through the stored clipboard", () => {
    const listed: Troop = {
      type: "knights",
      halfPoints: 7,
      ally: true,
      battleLine: "half",
      note: "Noble knights",
    };
    const game = knightsGeneral();
    const stands = game.stands.map((stand) => ({
      ...stand,
      troop: listed,
    }));
    const listedGame: GameState = { ...game, stands };
    const text = encodeClipboard({
      game: "triumph",
      paste: copied(listedGame, units([id("Knights")])),
    });
    const stored = readClipboard(text);
    if (stored === null) {
      throw new Error("expected the copy back");
    }
    const pasted = pastedInto(listedGame, stored.paste);

    expect(pasted.stands.map(({ troop }) => troop)).toEqual([listed, listed]);
  });
});

describe("pasting generals", () => {
  it("[troop.paste-general#cut] the only general, cut and pasted twice, is a general once", () => {
    const game = knightsGeneral();
    const clipboard = copied(game, units([id("Knights")]));
    const cut = okState(
      applyCommand(game, { type: "units.remove", args: { unitIds: [id("Knights")] } }),
    );
    const newId = newIds();
    const twice = pastedInto(pastedInto(cut, clipboard, newId), clipboard, newId);

    expect(twice.stands.map(({ troop }) => troop)).toEqual([
      { type: "knights", general: true },
      { type: "knights" },
    ]);
    expect(clipboard.units[0]?.stands[0]?.troop).toEqual({ type: "knights", general: true });
  });

  it("keeps one general per player within one paste, and a general for a player without one", () => {
    const game = knightsGeneral();
    const [knights] = copied(game, units([id("Knights")])).units;
    if (knights === undefined) {
      throw new Error("expected a copy");
    }
    const theirs = { ...knights, unit: withPlayer(knights.unit, 2) };
    const adapted = adaptedCopies(
      { ...game, units: [], stands: [] },
      { units: [knights, knights, theirs], terrain: [], looseTokens: [] },
    );
    expect(adapted.units.map(({ stands }) => stands[0]?.troop?.general)).toEqual([
      true,
      undefined,
      true,
    ]);
  });

  it("pastes a general as ordinary when its player's general is in reserve", () => {
    const game = knightsGeneral();
    const clipboard = copied(game, units([id("Knights")]));
    const inReserve = okState(
      applyCommand(game, {
        type: "army.take-off",
        args: { unitIds: [id("Knights")], place: "reserve" },
      }),
    );

    expect(pastedInto(inReserve, clipboard).stands.map(({ troop }) => troop)).toEqual([
      { type: "knights" },
    ]);
  });
});

/** A Triumph! game whose unit "Camp" has an 80 × 40 mm stand at (0, 0) with the camp `camp`. */
function lonelyCamp(): GameState {
  const stand: Stand = {
    ...standAt(id("Tent"), { shape: "rect", width: 80, depth: 40 }, 0),
    camp: "camp",
  };
  const unit = unitOf(id("Camp"), [stand.id], undefined, "Camp");
  return {
    ...tableWithUnits({ unit, stands: [stand] }),
    table: { width: 960, depth: 640, mat: "grass" },
    game: "triumph",
  };
}

describe("copying camps", () => {
  it("[camp.follow#paste] a moved and turned camp pastes as a camp named Camp 2", () => {
    const moves: Command[] = [
      { type: "units.move", args: { unitIds: [id("Camp")], by: { x: 100, y: 0 } } },
      { type: "unit.rotate", args: { unitId: id("Camp"), facing: 900 } },
    ];
    const game = moves.reduce(
      (state, command) => okState(applyCommand(state, command)),
      lonelyCamp(),
    );
    const plan = planned(game, copied(game, units([id("Camp")])), 0, 200);
    const pasted = okState(applyCommand(game, { type: "table.paste", args: plan }));

    expect(pasted.stands.map(({ camp }) => camp)).toEqual(["camp", "camp"]);
    expect(pasted.stands[0]).toMatchObject({ position: { x: 100, y: 0 }, facing: 900 });
    expect(pasted.units.map(({ name }) => name)).toEqual(["Camp", "Camp 2"]);
  });
});

describe("pastePlan", () => {
  it("gives the new game's unit new IDs and the next free name at the target", () => {
    const game = newGame();
    const copy = copied(game, units([NEW_GAME_UNIT_ID]));
    expect(planned(game, copy, 300, 200)).toEqual({
      units: [
        {
          unit: { ...game.units[0], id: id("New1"), name: "Unit 2", standIds: [id("New2")] },
          stands: [standAt(id("New2"), SQUARE_25, 300, 200)],
        },
      ],
      terrain: [],
      looseTokens: [],
    });
  });

  it("moves a group by a whole-mm offset about the centre of its box, halves up", () => {
    const game = gameWithUnitsNamed("A", "B");
    const copy = copied(game, units([id("U0"), id("U1")]));
    const plan = planned(game, copy, 0.5, 300);
    expect(plan.units.flatMap(({ stands }) => stands.map(({ position }) => position))).toEqual([
      { x: -49, y: 300 },
      { x: 51, y: 300 },
    ]);
  });

  it("moves a unit pasted onto the original aside, touching it", () => {
    const game = newGame();
    const copy = copied(game, units([NEW_GAME_UNIT_ID]));
    expect(planned(game, copy, 0, 0).units[0]?.stands[0]?.position).toEqual({ x: 0, y: -25 });
  });

  it("gives no-room when the table has no free space", () => {
    const stand = standAt(NEW_GAME_STAND_ID, { shape: "rect", width: 1829, depth: 1219 }, 0);
    const game = tableWithUnits({ unit: unitOf(NEW_GAME_UNIT_ID, [stand.id]), stands: [stand] });
    const copy = copied(game, units([NEW_GAME_UNIT_ID]));
    expect(pastePlan(game, copy, { x: 0, y: 0 }, { newId: newIds() })).toBe("no-room");
  });

  it("clamps two pieces near the east edge", () => {
    const game = { ...newGame(), terrain: [house("H", 0), house("R", 100)] };
    const copy = copySelection(game, NOTHING_SELECTED, [id("H"), id("R")], { terrainMode: true });
    expect(copy).not.toBeNull();
    const plan = planned(game, copy as TablePasteArgs, 900, 0);
    expect(plan.terrain).toEqual([{ ...house("New1", 814) }, { ...house("New2", 914) }]);
  });

  it("clamps an objective past the near edge, keeping its free number", () => {
    const game = newGame();
    const clipboard = { units: [], terrain: [], looseTokens: [objective("O1", 1, 0)] };
    expect(planned(game, clipboard, 0, -700).looseTokens).toEqual([
      { id: id("New1"), kind: "objective", position: { x: 0, y: -609 }, number: 1 },
    ]);
  });
});

/** The stores of a game with `selected` selected, pruned as the app does, and the commands applied. */
function clipboardIn(
  game: GameState,
  selected: Selection = NOTHING_SELECTED,
  storage = memoryStorage(),
) {
  const store = createAppStore(game);
  const selection = createSelectionStore(selected);
  const terrain = createTerrainStore();
  followSelection(selection, store);
  followTerrain(terrain, store);
  const applied: Command[] = [];
  store.onApplied((command) => applied.push(command));
  const clipboard = createClipboardStore(storage);
  const measure = createMeasureStore(store.getState);
  const stores: ClipboardStores = { store, selection, terrain, clipboard, measure };
  return { ...stores, stores, applied, held: () => clipboard.getState().contents?.paste };
}

/** Turns terrain mode on and selects every piece. */
function selectTerrain({ stores }: ReturnType<typeof clipboardIn>): void {
  switchTerrainMode(stores, { on: true });
  selectAllPieces(stores.terrain, stores.store);
}

/** Storage already holding `paste` as the clipboard. */
function holding(paste: Partial<TablePasteArgs>): ClipboardStorage {
  const storage = memoryStorage();
  const whole = { units: [], terrain: [], looseTokens: [], ...paste };
  storage.setItem(CLIPBOARD_KEY, encodeClipboard({ game: "generic", paste: whole }));
  return storage;
}

function pasteOf(command: Command | undefined): TablePasteArgs {
  if (command?.type !== "table.paste") {
    throw new Error(`Expected a table.paste, got ${command?.type}`);
  }
  return command.args;
}

const positionsOf = (items: readonly { position: { x: number; y: number } }[]) =>
  items.map(({ position }) => position);

describe("copying and cutting the selection", () => {
  it("[clip.copy#units] applies nothing, keeps the selection, and holds the units in game order", () => {
    const game = gameWithUnitsNamed("A", "B", "C");
    const selected = units([id("U2"), id("U0")]);
    const { stores, selection, applied, held } = clipboardIn(game, selected);

    expect(copySelected(stores)).toBe("copied");

    expect(applied).toEqual([]);
    expect(selection.getSelection()).toEqual(selected);
    expect(held()).toEqual({
      units: [
        { unit: game.units[0], stands: [game.stands[0]] },
        { unit: game.units[2], stands: [game.stands[2]] },
      ],
      terrain: [],
      looseTokens: [],
    });
  });

  it("[clip.copy#replace] copying B's unit replaces the copy of A's", () => {
    const game = gameWithUnitsNamed("A", "B", "C");
    const { stores, selection, held } = clipboardIn(game, units([id("U0")]));
    copySelected(stores);

    selection.dispatch({ type: "all", unitIds: [id("U1")] });
    copySelected(stores);

    expect(held()).toEqual({
      units: [{ unit: game.units[1], stands: [game.stands[1]] }],
      terrain: [],
      looseTokens: [],
    });
  });

  it("[clip.cut#units] applies one units.remove; Paste puts the unit back at the target, alone selected", () => {
    const { stores, selection, applied } = clipboardIn(
      gameWithUnitsNamed("Alpha", "Bravo", "Charlie"),
      units([id("U0")]),
    );

    expect(cutSelected(stores)).toBe("copied");
    expect(selection.getSelection().ids).toEqual([]);
    expect(pasteClipboard(stores, { x: 0, y: 300 })).toBe("pasted");

    expect(applied).toHaveLength(2);
    expect(applied[0]).toEqual({ type: "units.remove", args: { unitIds: [id("U0")] } });
    const [added] = pasteOf(applied[1]).units;
    expect(added?.unit.name).toBe("Alpha");
    expect(positionsOf(added?.stands ?? [])).toEqual([{ x: 0, y: 300 }]);
    expect(selection.getSelection()).toEqual(units([added?.unit.id ?? ""]));
  });

  it("[clip.cut#terrain] in terrain mode applies one terrain.remove of W and H and holds both", () => {
    const wood: TerrainPiece = {
      ...house("W", -300),
      kind: "wood",
      size: { type: "area", outline: "oval", width: 100, depth: 100 },
    };
    const game = { ...newGame(), terrain: [wood, house("H", 300)] };
    const shown = clipboardIn(game);
    selectTerrain(shown);
    expect(shown.terrain.getState().selection).toEqual([id("W"), id("H")]);

    expect(cutSelected(shown.stores)).toBe("copied");

    expect(shown.applied).toEqual([
      { type: "terrain.remove", args: { terrainIds: [id("W"), id("H")] } },
    ]);
    expect(shown.terrain.getState().selection).toEqual([]);
    expect(shown.held()).toEqual({ units: [], terrain: game.terrain, looseTokens: [] });
  });

  it("[clip.cut#undo] undoing a cut restores the new game and keeps the clipboard usable", () => {
    const game = newGame();
    const { stores, store, clipboard } = clipboardIn(game, units([NEW_GAME_UNIT_ID]));

    cutSelected(stores);
    expect(store.getState().units).toEqual([]);
    store.undo();

    expect(store.getState()).toEqual(game);
    expect(usableClipboard(clipboard.getState().contents, store.getState())).not.toBeNull();
  });
});

describe("pasting the clipboard", () => {
  it("[clip.paste#twice] adds Unit 2 at the first target and Unit 3 at the second, with new IDs", () => {
    const { stores, selection, applied } = clipboardIn(newGame(), units([NEW_GAME_UNIT_ID]));
    copySelected(stores);
    const targets = [
      { x: 300, y: 200 },
      { x: -300, y: 200 },
    ];

    for (const target of targets) {
      expect(pasteClipboard(stores, target)).toBe("pasted");
    }

    const added = applied.flatMap((command) => pasteOf(command).units);
    expect(added).toEqual(
      targets.map((position, i) => ({
        unit: {
          id: expect.stringMatching(/^.{21}$/),
          name: `Unit ${i + 2}`,
          formation: { type: "skirmish", chain: 25, spread: 229 },
          standIds: [added[i]?.stands[0]?.id],
        },
        stands: [{ id: expect.stringMatching(/^.{21}$/), base: SQUARE_25, position, facing: 0 }],
      })),
    );
    const ids = added.flatMap(({ unit, stands }) => [unit.id, ...stands.map((stand) => stand.id)]);
    expect(new Set([NEW_GAME_UNIT_ID, NEW_GAME_STAND_ID, ...ids]).size).toBe(6);
    expect(selection.getSelection()).toEqual(units([added[1]?.unit.id ?? ""]));
  });

  it("[clip.paste#tokens] the pasted unit keeps its 2 pinned tokens and its first stand's 3 wounds", () => {
    const base = newGame();
    const game: GameState = {
      ...base,
      units: base.units.map((unit) => ({ ...unit, tokens: [{ kind: "pinned", count: 2 }] })),
      stands: base.stands.map((stand) => ({ ...stand, wounds: 3 })),
    };
    const { stores, store, held } = clipboardIn(game, units([NEW_GAME_UNIT_ID]));

    copySelected(stores);
    pasteClipboard(stores, { x: 0, y: 0 });

    expect(store.getState().units).toHaveLength(2);
    expect(store.getState().units[1]?.tokens).toEqual([{ kind: "pinned", count: 2 }]);
    expect(store.getState().stands[1]?.wounds).toBe(3);
    expect(held()).toBeDefined();
  });

  it("[clip.place#layout] a regiment keeps its layout about the target (-300, 0)", () => {
    const base: Base = { shape: "rect", width: 20, depth: 20 };
    const stands = [
      standAt(id("S1"), base, 100, 100),
      standAt(id("S2"), base, 120, 100),
      standAt(id("S3"), base, 100, 80),
    ];
    const standIds = stands.map((stand) => stand.id);
    const unit = unitOf(id("Spearmen"), standIds, { type: "close-order", files: 2 }, "Spearmen");
    const { stores, applied } = clipboardIn(tableWithUnits({ unit, stands }), units([unit.id]));
    copySelected(stores);

    pasteClipboard(stores, { x: -300, y: 0 });

    const pasted = pasteOf(applied[0]).units[0]?.stands ?? [];
    expect(pasted.map(({ position, facing }) => ({ position, facing }))).toEqual([
      { position: { x: -310, y: 10 }, facing: 0 },
      { position: { x: -290, y: 10 }, facing: 0 },
      { position: { x: -310, y: -10 }, facing: 0 },
    ]);
  });

  it("[clip.place-units#aside] a new game's unit pasted onto itself lands at (0, -25)", () => {
    const { stores, applied } = clipboardIn(newGame(), units([NEW_GAME_UNIT_ID]));
    copySelected(stores);

    pasteClipboard(stores, { x: 0, y: 0 });

    expect(positionsOf(pasteOf(applied[0]).units[0]?.stands ?? [])).toEqual([{ x: 0, y: -25 }]);
  });

  it("[clip.place-clamp#terrain] H and R pasted at (900, 0) land at (814, 0) and (914, 0), both selected", () => {
    const shown = clipboardIn({ ...newGame(), terrain: [house("H", 0), house("R", 100)] });
    selectTerrain(shown);
    copySelected(shown.stores);

    pasteClipboard(shown.stores, { x: 900, y: 0 });

    const { terrain } = pasteOf(shown.applied[0]);
    expect(positionsOf(terrain)).toEqual([
      { x: 814, y: 0 },
      { x: 914, y: 0 },
    ]);
    expect(shown.terrain.getState().selection).toEqual(terrain.map((piece) => piece.id));
  });

  it("[clip.place-clamp#token] an objective pasted at (0, -700) lands at (0, -609), the only selected token", () => {
    const game = { ...newGame(), looseTokens: [objective("O1", 1, 0)] };
    const { stores, selection, applied } = clipboardIn(game, { kind: "loose", ids: [id("O1")] });
    copySelected(stores);

    pasteClipboard(stores, { x: 0, y: -700 });

    const { looseTokens } = pasteOf(applied[0]);
    expect(positionsOf(looseTokens)).toEqual([{ x: 0, y: -609 }]);
    expect(selection.getSelection()).toEqual({
      kind: "loose",
      ids: looseTokens.map((token) => token.id),
    });
  });

  it("[clip.mode#to-terrain] pasting a house turns terrain mode on, selects only it and no unit", () => {
    const { stores, selection, terrain, applied } = clipboardIn(
      newGame(),
      units([NEW_GAME_UNIT_ID]),
      holding({ terrain: [house("H", 0)] }),
    );

    pasteClipboard(stores, { x: 0, y: 0 });

    const [copy] = pasteOf(applied[0]).terrain;
    expect(terrain.getState()).toMatchObject({ mode: true, selection: [copy?.id] });
    expect(selection.getSelection().ids).toEqual([]);
  });

  it("[clip.mode#from-terrain] pasting a unit in terrain mode turns it off, selects only the unit and no piece", () => {
    const shown = clipboardIn(
      { ...newGame(), terrain: [house("H", 300)] },
      NOTHING_SELECTED,
      holding(copied(gameWithUnitsNamed("Spearmen"), units([id("U0")]))),
    );
    selectTerrain(shown);
    expect(shown.terrain.getState().selection).toEqual([id("H")]);

    pasteClipboard(shown.stores, { x: 0, y: 0 });

    const [added] = pasteOf(shown.applied[0]).units;
    expect(shown.terrain.getState()).toMatchObject({ mode: false, selection: [] });
    expect(shown.selection.getSelection()).toEqual(units([added?.unit.id ?? ""]));
  });

  it("[clip.storage#new-game] Spearmen copied, then a new game and Paste, adds a second unit named Spearmen", () => {
    const { stores, store } = clipboardIn(gameWithUnitsNamed("Spearmen"), units([id("U0")]));
    copySelected(stores);

    startNewGame({
      ...stores,
      store,
      camera: createCameraStore(),
      measure: createMeasureStore(store.getState),
      dice: createDiceStore(),
      lastPlayer: createLastPlayerStore(),
      terrainCard: createTerrainCardStore(),
    });
    expect(pasteClipboard(stores, { x: 0, y: 0 })).toBe("pasted");

    expect(store.getState().units.map(({ name }) => name)).toEqual(["Unit 1", "Spearmen"]);
  });
});

describe("pasted names", () => {
  it('[clip.names#numbers] "Spearmen", "Spearmen 3" and "Archers 2" paste as "Spearmen 2", "Spearmen 4" and "Archers 3"', () => {
    const game = gameWithUnitsNamed("Spearmen", "Spearmen 3", "Archers 2");
    const copy = copied(game, units(game.units.map((unit) => unit.id)));
    const plan = planned(game, copy, 0, 300);
    expect(plan.units.map(({ unit }) => unit.name)).toEqual([
      "Spearmen 2",
      "Spearmen 4",
      "Archers 3",
    ]);
  });

  it('[clip.names#long] 40 letters x paste as 38 letters x and " 2"', () => {
    const game = gameWithUnitsNamed("x".repeat(40));
    const copy = copied(game, units([id("U0")]));
    expect(planned(game, copy, 0, 300).units[0]?.unit.name).toBe(`${"x".repeat(38)} 2`);
  });

  it("keeps a name no unit has", () => {
    const game = gameWithUnitsNamed("Spearmen");
    const copy = copied(game, units([id("U0")]));
    expect(planned(newGame(), copy, 0, 300).units[0]?.unit.name).toBe("Spearmen");
  });
});

describe("pasted objective numbers", () => {
  const marker: LooseToken = {
    id: id("M2"),
    kind: "marker",
    position: { x: 100, y: 300 },
    number: 2,
  };
  const blast: LooseToken = { id: id("B"), kind: "blast", position: { x: 200, y: 300 } };

  it("[clip.numbers#objectives] objectives 1 and 3 paste as 2 and 4, and marker 2 stays 2", () => {
    const game = {
      ...newGame(),
      looseTokens: [objective("O1", 1, -100), objective("O3", 3, 0), marker],
    };
    const copy = copySelection(game, { kind: "loose", ids: [id("O1"), id("O3"), id("M2")] }, [], {
      terrainMode: false,
    });
    const plan = planned(game, copy as TablePasteArgs, 0, -300);
    expect(plan.looseTokens.map(({ kind, number }) => [kind, number])).toEqual([
      ["objective", 2],
      ["objective", 4],
      ["marker", 2],
    ]);
  });

  it("leaves unnumbered tokens unnumbered, and an objective unnumbered when 1 to 99 are taken", () => {
    const all = Array.from({ length: 99 }, (_, i) => objective(`O${i + 1}`, i + 1, 0));
    const game = { ...newGame(), looseTokens: all };
    const clipboard = { units: [], terrain: [], looseTokens: [objective("O1", 1, 0), blast] };
    const plan = planned(game, clipboard, 0, 0);
    expect(plan.looseTokens.map((token) => "number" in token)).toEqual([false, false]);
  });
});
