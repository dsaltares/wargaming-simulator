import { encodeGameFile } from "@wargaming/core/game-file.ts";
import { startHistory } from "@wargaming/core/history.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";
import { controlsDice, INITIAL_CONTROLS } from "#/logic/dice-controls.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { createLastPlayerStore } from "#/renderer/last-player-store.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import {
  type GameActionStores,
  loadGame,
  newGame,
  requestReplace,
  saveGame,
} from "#/shell/game-actions.ts";

const STAND = "V1StGXR8_Z5jdHi6B-myT";
const EXAMPLE = `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"${STAND}","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["${STAND}"]}],"rolls":[]},"commands":[{"type":"stand.move","args":{"standId":"${STAND}","to":{"x":300,"y":-200}}}],"step":0}`;

/** The stores of a new Generic game. */
function gameStores(): GameActionStores & { store: AppStore } {
  const store = createAppStore(createNewGame());
  return {
    store,
    dice: createDiceStore(),
    camera: createCameraStore(),
    selection: createSelectionStore(),
    measure: createMeasureStore(store.getState),
    terrain: createTerrainStore(),
    lastPlayer: createLastPlayerStore(),
    terrainCard: createTerrainCardStore(),
  };
}

function filesPicking(picked: PickedFile | null): GameFiles & { downloads: string[] } {
  const downloads: string[] = [];
  return {
    downloads,
    download: (text) => downloads.push(text),
    pick: () => Promise.resolve(picked),
    now: () => new Date(2026, 11, 16, 9, 5),
  };
}

/** Loads the file and returns the messages it was refused with. */
async function load(stores: GameActionStores, picked: PickedFile | null): Promise<string[]> {
  const refused: string[] = [];
  await loadGame(stores, filesPicking(picked), (message) => refused.push(message));
  return refused;
}

function standA(store: AppStore): string {
  return store.getState().stands[0]?.id ?? "";
}

function moveA(store: AppStore, x: number): void {
  const args = { standId: standA(store), to: { x, y: 0 } };
  expect(store.dispatch({ type: "stand.move", args }).ok).toBe(true);
}

describe("loading a game file", () => {
  const positionOf = (store: AppStore, id: string) =>
    store.getState().stands.find((stand) => stand.id === id)?.position;

  it("[file.load#roundtrip] a saved game loads at its step, with undo and redo across its history", async () => {
    const stores = gameStores();
    const { store } = stores;
    const a = standA(store);
    for (const x of [100, 200, 300]) {
      moveA(store, x);
    }
    store.undo();
    const files = filesPicking(null);
    saveGame(store, files);
    newGame(stores);
    expect(positionOf(store, a)).toBeUndefined();

    const name = "wargame-2026-12-16-0905.json";
    expect(await load(stores, { name, text: files.downloads[0] ?? "" })).toEqual([]);

    expect(positionOf(store, a)).toEqual({ x: 200, y: 0 });
    expect(store.getHistory()).toMatchObject({ step: 2, saved: 2 });
    expect(store.getHistory().commands).toHaveLength(3);
    expect(store.redo()).toBe(true);
    expect(positionOf(store, a)).toEqual({ x: 300, y: 0 });
    expect([store.undo(), store.undo(), store.undo()]).toEqual([true, true, true]);
    expect(positionOf(store, a)).toEqual({ x: 0, y: 0 });
  });

  it("[file.load#cancel] cancelling the picker leaves the game, its history and the selection", async () => {
    const stores = gameStores();
    const { store, selection } = stores;
    moveA(store, 100);
    selection.dispatch({ type: "added", unitId: store.getState().units[0]?.id ?? "" });
    const before = [store.getState(), store.getHistory(), selection.getSelection()];

    expect(await load(stores, null)).toEqual([]);

    const after = [store.getState(), store.getHistory(), selection.getSelection()];
    expect(after.map((value, i) => value === before[i])).toEqual([true, true, true]);
  });

  const unknownStand = `{"type":"stand.move","args":{"standId":"AAAAAAAAAAAAAAAAAAAAA","to":{"x":0,"y":0}}}`;

  it.each([
    [
      "[file.load-errors#not-json] a file that isn't JSON",
      { name: "notes.json", text: "hello" },
      `"notes.json" isn't a saved game.`,
    ],
    [
      "[file.load-errors#version] a file of another version",
      { name: "old.json", text: EXAMPLE.replace('"version":1', '"version":2') },
      `"old.json" was saved by an unsupported version.`,
    ],
    [
      "[file.load-errors#replay] a file whose command can't be replayed",
      { name: "bad.json", text: EXAMPLE.replace("}}],", `}},${unknownStand}],`) },
      `"bad.json" is damaged: step 2 can't be applied.`,
    ],
  ])("%s is refused with its message and changes nothing", async (_, picked, message) => {
    const stores = gameStores();
    moveA(stores.store, 100);
    const state = stores.store.getState();
    const history = stores.store.getHistory();

    expect(await load(stores, picked)).toEqual([message]);

    expect(stores.store.getState()).toBe(state);
    expect(stores.store.getHistory()).toBe(history);
  });
});

describe("replacing an unsaved game", () => {
  /** What asking to replace the game does: runs at once, or asks first. */
  function asked(store: AppStore): string[] {
    const seen: string[] = [];
    requestReplace(
      store,
      () => seen.push("replaced"),
      (action) => {
        seen.push("asked");
        action();
      },
    );
    return seen;
  }

  it("[file.unsaved#clean] an untouched or saved game is replaced without asking", () => {
    const { store } = gameStores();
    expect(asked(store)).toEqual(["replaced"]);

    moveA(store, 100);
    expect(asked(store)).toEqual(["asked", "replaced"]);

    saveGame(store, filesPicking(null));
    expect(asked(store)).toEqual(["replaced"]);
  });
});

describe("the dice controls in the game that replaces another", () => {
  /** A Generic game's stores, the dice set to 2 D6 and 1 Scatter with target 5+. */
  function storesWithDiceSet() {
    const stores = gameStores();
    stores.dice.dispatch({ type: "more", kind: "d6" });
    stores.dice.dispatch({ type: "more", kind: "scatter" });
    stores.dice.dispatch({ type: "target", target: 5 });
    return stores;
  }

  it("[pack.dice#reset] loading another pack's game resets the controls", async () => {
    const stores = storesWithDiceSet();
    const text = encodeGameFile(startHistory(newGameFor(PACKS.triumph, nanoid)));

    expect(await load(stores, { name: "triumph.json", text })).toEqual([]);

    expect(stores.store.getState().game).toBe("triumph");
    expect(stores.dice.getState().controls).toEqual(INITIAL_CONTROLS);
  });

  it("[pack.dice#reset] a new game of the same pack keeps the counts and target", () => {
    const stores = storesWithDiceSet();

    newGame(stores, newGameFor(PACKS.generic, nanoid));

    const { controls } = stores.dice.getState();
    expect(controlsDice(controls)).toEqual(["d6", "d6", "scatter"]);
    expect(controls.target).toBe(5);
  });
});
