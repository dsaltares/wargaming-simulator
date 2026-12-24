import type { Command } from "@wargaming/core/commands/command.ts";
import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { standAt, unitOf } from "@wargaming/core/test/fixtures.ts";
import type { Battle } from "@wargaming/core/triumph/battle.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { addTroopsInPlace } from "#/shell/triumph/add-troops.ts";

const SKIRMISH = { type: "skirmish", chain: 25, spread: 229 };
const SPEAR_BASE = { shape: "rect", width: 40, depth: 15 } as const;

function counter(prefix: string): () => EntityId {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

function triumphGame(): GameState {
  return newGameFor(PACKS.triumph, counter("old"));
}

/** A Triumph! game holding the stands, each alone in a unit named as given. */
function triumphWith(...units: { name: string; stand: GameState["stands"][number] }[]) {
  const game = triumphGame();
  return {
    ...game,
    stands: units.map(({ stand }) => stand),
    units: units.map(({ name, stand }, i) =>
      unitOf(`U${String(i).padStart(20, "0")}`, [stand.id], undefined, name),
    ),
  };
}

function setUp(game: GameState, focus = { x: 0, y: 0 }) {
  const store = createGameStore(game);
  const commands: Command[] = [];
  const recording: GameStore = {
    ...store,
    dispatch(command) {
      commands.push(command);
      return store.dispatch(command);
    },
  };
  const camera = createCameraStore({ focus, distance: 1000, yaw: 0, pitch: 20 });
  const selection = createSelectionStore();
  const newId = counter("new");
  const add = (adds: TroopOrCamp) =>
    addTroopsInPlace({ store: recording, camera, selection }, adds, newId);
  return { store, commands, selection, add };
}

const positionsOf = (state: GameState) =>
  state.stands.map(({ position, facing }) => ({ ...position, facing }));

describe("adding troops", () => {
  it("[pack.add-unit#add] adds one Knights stand at the focus, the only selection", () => {
    const { store, commands, selection, add } = setUp(triumphGame(), { x: 0, y: -200 });
    expect(add({ kind: "troop", type: "knights", count: 1, general: false, player: 1 })).toBe(true);

    expect(commands.map(({ type }) => type)).toEqual(["table.paste"]);
    const { units, stands } = store.getState();
    expect(units).toEqual([
      { id: units[0]?.id, name: "Knights", formation: SKIRMISH, standIds: [stands[0]?.id] },
    ]);
    expect(stands).toEqual([
      {
        id: stands[0]?.id,
        base: { shape: "rect", width: 40, depth: 30 },
        position: { x: 0, y: -200 },
        facing: 0,
        troop: { type: "knights" },
      },
    ]);
    expect(selection.getSelection()).toEqual({ kind: "units", ids: [units[0]?.id] });
  });

  it("[troop.add#row] adds four Spear in one paste, the first the general, all selected; one undo removes them", () => {
    const before = triumphGame();
    const { store, commands, selection, add } = setUp(before, { x: 0, y: -200 });
    add({ kind: "troop", type: "spear", count: 4, general: true, player: 1 });

    expect(commands.map(({ type }) => type)).toEqual(["table.paste"]);
    const { units, stands } = store.getState();
    expect(units.map(({ name }) => name)).toEqual(["Spear", "Spear 2", "Spear 3", "Spear 4"]);
    for (const unit of units) {
      expect(unit.formation).toEqual(SKIRMISH);
      expect(unit.standIds).toHaveLength(1);
    }
    expect(units.map(({ standIds }) => standIds[0])).toEqual(stands.map(({ id }) => id));
    expect(stands.map(({ base }) => base)).toEqual(Array(4).fill(SPEAR_BASE));
    expect(stands.map(({ troop }) => troop)).toEqual([
      { type: "spear", general: true },
      { type: "spear" },
      { type: "spear" },
      { type: "spear" },
    ]);
    const ids = [...units.map(({ id }) => id), ...stands.map(({ id }) => id)];
    expect(new Set(ids).size).toBe(8);
    for (const id of ids) {
      expect(id).toMatch(/^new[0-9]{18}$/);
    }
    expect(selection.getSelection()).toEqual({ kind: "units", ids: units.map(({ id }) => id) });

    store.undo();
    expect(store.getState().units).toEqual([]);
    expect(store.getState()).toEqual(before);
  });

  it("[troop.one-general#add] two Knights led by a general take over from A in one paste; one undo brings A back", () => {
    const general = {
      ...standAt("A".repeat(21), SPEAR_BASE, 300),
      troop: { type: "spear", general: true },
    } as const;
    const before = triumphWith({ name: "Spear", stand: general });
    const { store, commands, add } = setUp(before);
    add({ kind: "troop", type: "knights", count: 2, general: true, player: 1 });

    expect(commands.map(({ type }) => type)).toEqual(["table.paste"]);
    const { units, stands } = store.getState();
    expect(units.map((unit) => unit.player ?? 1)).toEqual([1, 1, 1]);
    expect(stands.map(({ troop }) => troop)).toEqual([
      { type: "spear" },
      { type: "knights", general: true },
      { type: "knights" },
    ]);
    expect(stands[1]?.id).toBe(units[1]?.standIds[0]);

    store.undo();
    expect(store.getState()).toEqual(before);
  });

  it('[troop.add#names] names three Spear "Spear", "Spear 3" and "Spear 4" beside "Spear 2"', () => {
    const game = triumphWith({ name: "Spear 2", stand: standAt("S".repeat(21), SPEAR_BASE, 300) });
    const { store, add } = setUp(game);
    add({ kind: "troop", type: "spear", count: 3, general: false, player: 1 });

    expect(store.getState().units.map(({ name }) => name)).toEqual([
      "Spear 2",
      "Spear",
      "Spear 3",
      "Spear 4",
    ]);
  });

  it("[troop.add-place#row] centres four Spear on the focus rounded to whole mm, facing 0", () => {
    const { store, add } = setUp(triumphGame(), { x: 0.4, y: -200 });
    add({ kind: "troop", type: "spear", count: 4, general: false, player: 1 });

    expect(positionsOf(store.getState())).toEqual([
      { x: -60, y: -200, facing: 0 },
      { x: -20, y: -200, facing: 0 },
      { x: 20, y: -200, facing: 0 },
      { x: 60, y: -200, facing: 0 },
    ]);
  });

  it("[troop.add-place#aside] moves two Knights aside as a block from a stand at the focus", () => {
    const game = triumphWith({ name: "Spear", stand: standAt("S".repeat(21), SPEAR_BASE, 0) });
    const { store, add } = setUp(game);
    add({ kind: "troop", type: "knights", count: 2, general: false, player: 1 });

    expect(positionsOf(store.getState()).slice(1)).toEqual([
      { x: -20, y: -25, facing: 0 },
      { x: 20, y: -25, facing: 0 },
    ]);
  });

  it("[troop.add-place#no-room] applies nothing when a stand fills the table", () => {
    const filler = standAt("S".repeat(21), { shape: "rect", width: 960, depth: 640 }, 0);
    const game = triumphWith({ name: "Filler", stand: filler });
    const { store, commands, selection, add } = setUp(game);

    expect(add({ kind: "troop", type: "archers", count: 1, general: false, player: 1 })).toBe(
      false,
    );
    expect(commands).toEqual([]);
    expect(store.getState()).toEqual(game);
    expect(selection.getSelection()).toEqual(createSelectionStore().getSelection());
  });
});

describe("adding a camp", () => {
  const Camp = { kind: "camp", camp: "camp", width: 80, depth: 40, player: 1 } as const;

  it("[camp.add#sized] adds one Fortified Camp at the focus in one paste, selected; one undo removes it", () => {
    const before = triumphGame();
    const { store, commands, selection, add } = setUp(before, { x: 0, y: -300 });
    expect(add({ kind: "camp", camp: "fortified-camp", width: 150, depth: 40, player: 1 })).toBe(
      true,
    );

    expect(commands.map(({ type }) => type)).toEqual(["table.paste"]);
    const { units, stands } = store.getState();
    expect(units).toEqual([
      { id: units[0]?.id, name: "Fortified Camp", formation: SKIRMISH, standIds: [stands[0]?.id] },
    ]);
    expect(stands).toEqual([
      {
        id: stands[0]?.id,
        base: { shape: "rect", width: 150, depth: 40 },
        position: { x: 0, y: -300 },
        facing: 0,
        camp: "fortified-camp",
      },
    ]);
    expect(stands[0]).not.toHaveProperty("troop");
    expect(selection.getSelection()).toEqual({ kind: "units", ids: [units[0]?.id] });

    store.undo();
    expect(store.getState()).toEqual(before);
  });

  it('[camp.add#names] names a second Camp "Camp 2"', () => {
    const stand = {
      ...standAt("S".repeat(21), { shape: "rect", width: 80, depth: 40 }, 300),
      camp: "camp",
    } as const;
    const { store, add } = setUp(triumphWith({ name: "Camp", stand }));
    add(Camp);

    expect(store.getState().units.map(({ name }) => name)).toEqual(["Camp", "Camp 2"]);
  });

  it("[camp.add-place#aside] moves a 4 × 2 MU Camp aside from a stand at the focus", () => {
    const game = triumphWith({ name: "Spear", stand: standAt("S".repeat(21), SPEAR_BASE, 0) });
    const { store, add } = setUp(game);
    add(Camp);

    expect(positionsOf(store.getState()).slice(1)).toEqual([{ x: 0, y: -30, facing: 0 }]);
  });

  it("[camp.add-place#no-room] applies nothing when a stand fills the table", () => {
    const filler = standAt("S".repeat(21), { shape: "rect", width: 960, depth: 640 }, 0);
    const game = triumphWith({ name: "Filler", stand: filler });
    const { store, commands, selection, add } = setUp(game);

    expect(add(Camp)).toBe(false);
    expect(commands).toEqual([]);
    expect(store.getState()).toEqual(game);
    expect(selection.getSelection()).toEqual(createSelectionStore().getSelection());
  });
});

describe("adding for a player", () => {
  it("[player.add-field#triumph] 3 Spear for Player 2, then a Camp for the same player, are all theirs", () => {
    const store = createGameStore(triumphGame());
    const stores = { store, camera: createCameraStore(), selection: createSelectionStore() };
    const newId = counter("new");
    addTroopsInPlace(
      stores,
      { kind: "troop", type: "spear", count: 3, general: false, player: 2 },
      newId,
    );
    addTroopsInPlace(
      stores,
      { kind: "camp", camp: "camp", width: 80, depth: 40, player: 2 },
      newId,
    );

    expect(store.getState().units.map(({ player }) => player)).toEqual([2, 2, 2, 2]);
  });
});

const CENTRE: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };
const FIRST_CAMP: Battle = { ...CENTRE, step: "first-camp" };
const CAMP_80 = { kind: "camp", camp: "camp", width: 80, depth: 40 } as const;

function campOf(width: number) {
  return {
    ...standAt("C".repeat(21), { shape: "rect", width, depth: 40 }, 0),
    position: { x: 0, y: 300 },
    facing: 1800,
    camp: "camp",
  } as const;
}

describe("placing during deployment", () => {
  it("[battle.place-troops#far] four Spear for each player at their edge, facing the enemy", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: CENTRE });
    add({ kind: "troop", type: "spear", count: 4, general: false, player: 1 });
    add({ kind: "troop", type: "spear", count: 4, general: false, player: 2 });

    expect(positionsOf(store.getState())).toEqual([
      { x: 60, y: 168, facing: 1800 },
      { x: 20, y: 168, facing: 1800 },
      { x: -20, y: 168, facing: 1800 },
      { x: -60, y: 168, facing: 1800 },
      { x: -60, y: -168, facing: 0 },
      { x: -20, y: -168, facing: 0 },
      { x: 20, y: -168, facing: 0 },
      { x: 60, y: -168, facing: 0 },
    ]);
  });

  it("[battle.place-troops#corner] two Knights stay on the table from a focus off to the side", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: CENTRE }, { x: 470, y: 300 });
    add({ kind: "troop", type: "knights", count: 2, general: false, player: 1 });

    expect(positionsOf(store.getState())).toEqual([
      { x: 460, y: 300, facing: 1800 },
      { x: 420, y: 300, facing: 1800 },
    ]);
  });

  it("[battle.place-troops#over] after the deployment a Spear goes at the focus facing 0", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: { ...CENTRE, step: "done" } });
    add({ kind: "troop", type: "spear", count: 1, general: false, player: 1 });

    expect(positionsOf(store.getState())).toEqual([{ x: 0, y: 0, facing: 0 }]);
  });

  it("[battle.place-camp#third] each player's camp touches their edge within the centre third", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: FIRST_CAMP }, { x: 400, y: 0 });
    add({ ...CAMP_80, player: 1 });
    add({ ...CAMP_80, player: 2 });

    expect(positionsOf(store.getState())).toEqual([
      { x: 120, y: 300, facing: 1800 },
      { x: 120, y: -300, facing: 0 },
    ]);
  });

  it("[battle.place-camp#late] a pack train goes anywhere along the edge", () => {
    const battle: Battle = { ...CENTRE, lateCamps: ["a"], step: "late-first-camp" };
    const { store, add } = setUp({ ...triumphGame(), battle }, { x: 400, y: 0 });
    add({ ...CAMP_80, camp: "pack-camels", player: 1 });

    expect(positionsOf(store.getState())).toEqual([{ x: 400, y: 300, facing: 1800 }]);
  });

  it("[battle.place-aside#zone] a Spear moves aside and stays in the zone", () => {
    const spear = { ...standAt("S".repeat(21), SPEAR_BASE, 0), position: { x: 0, y: 168 } };
    const game = triumphWith({ name: "Spear", stand: { ...spear, facing: 1800 } });
    const { store, add } = setUp({ ...game, battle: CENTRE });
    add({ kind: "troop", type: "spear", count: 1, general: false, player: 1 });

    expect(positionsOf(store.getState())[1]).toEqual({ x: 0, y: 183, facing: 1800 });
  });

  it("[battle.place-aside#camp] a camp moves aside along the edge", () => {
    const game = triumphWith({ name: "Camp", stand: campOf(80) });
    const { store, add } = setUp({ ...game, battle: FIRST_CAMP });
    add({ ...CAMP_80, player: 1 });

    expect(positionsOf(store.getState())[1]).toEqual({ x: -80, y: 300, facing: 1800 });
  });

  it("[battle.place-aside#full] with the centre third full, a camp goes to the nearest free place", () => {
    const game = triumphWith({ name: "Camp", stand: campOf(320) });
    const { store, add } = setUp({ ...game, battle: FIRST_CAMP });
    add({ ...CAMP_80, player: 1 });

    expect(positionsOf(store.getState())[1]).toEqual({ x: 0, y: 260, facing: 1800 });
  });
});

describe("placing the widest units during deployment", () => {
  const xs = Array.from({ length: 24 }, (_, i) => -460 + 40 * i);

  it("[battle.place-troops] 24 Spear for each player fill their edge's width", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: CENTRE });
    expect(add({ kind: "troop", type: "spear", count: 24, general: false, player: 1 })).toBe(true);
    expect(add({ kind: "troop", type: "spear", count: 24, general: false, player: 2 })).toBe(true);

    expect(positionsOf(store.getState())).toEqual([
      ...xs.map((x) => ({ x: -x, y: 168, facing: 1800 })),
      ...xs.map((x) => ({ x, y: -168, facing: 0 })),
    ]);
  });

  it("[battle.place-camp] a 16 × 4 MU camp for each player fills the centre third of their edge", () => {
    const { store, add } = setUp({ ...triumphGame(), battle: FIRST_CAMP }, { x: 400, y: 0 });
    const wide = { kind: "camp", camp: "fortified-camp", width: 320, depth: 80 } as const;
    expect(add({ ...wide, player: 1 })).toBe(true);
    expect(add({ ...wide, player: 2 })).toBe(true);

    expect(positionsOf(store.getState())).toEqual([
      { x: 0, y: 280, facing: 1800 },
      { x: 0, y: -280, facing: 0 },
    ]);
  });
});

describe("placing when the zone is full", () => {
  it("[battle.place-aside] with the zone full, a Spear goes to the nearest free place on the table", () => {
    const filler = { ...standAt("F".repeat(21), { shape: "rect", width: 960, depth: 160 }, 0) };
    const game = triumphWith({ name: "Filler", stand: { ...filler, position: { x: 0, y: 240 } } });
    const { store, add } = setUp({ ...game, battle: CENTRE });
    add({ kind: "troop", type: "spear", count: 1, general: false, player: 1 });

    expect(positionsOf(store.getState())[1]).toEqual({ x: 0, y: 148, facing: 1800 });
  });

  it("[battle.place-aside] with the table full, nothing is applied", () => {
    const filler = standAt("F".repeat(21), { shape: "rect", width: 960, depth: 640 }, 0);
    const game = { ...triumphWith({ name: "Filler", stand: filler }), battle: CENTRE };
    const { store, commands, add } = setUp(game);

    expect(add({ kind: "camp", camp: "camp", width: 80, depth: 40, player: 2 })).toBe(false);
    expect(commands).toEqual([]);
    expect(store.getState()).toEqual(game);
  });
});
