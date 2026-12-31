import { decodeJson } from "@wargaming/core/codec.ts";
import { AutosaveSchema } from "@wargaming/core/game-file.ts";
import { startHistory } from "@wargaming/core/history.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import type { AppStore } from "#/shell/app-store.ts";
import {
  AUTOSAVE_KEY,
  type AutosaveStorage,
  attachAutosave,
  RESTORE_FAILED_MESSAGE,
  STORAGE_FULL_MESSAGE,
  storeFromAutosave,
} from "#/shell/autosave.ts";

type FakeStorage = AutosaveStorage & { items: Map<string, string> };

function fakeStorage(entries: [string, string][] = []): FakeStorage {
  const items = new Map(entries);
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

function autosaved({ items }: FakeStorage) {
  const decoded = decodeJson(AutosaveSchema, items.get(AUTOSAVE_KEY) ?? "");
  if (!decoded.ok) {
    throw new Error("No readable autosave was written");
  }
  return decoded.value;
}

/** The page's store on `storage`, autosaving to it, and the warnings it gave. */
function autosaving(storage: FakeStorage): { store: AppStore; warnings: string[] } {
  const { store } = storeFromAutosave(storage);
  const warnings: string[] = [];
  attachAutosave(store, storage, (message) => warnings.push(message));
  return { store, warnings };
}

function moveA(store: AppStore, x: number) {
  const args = { standId: store.getState().stands[0]?.id ?? "", to: { x, y: 0 } };
  expect(store.dispatch({ type: "stand.move", args }).ok).toBe(true);
  return { type: "stand.move", args };
}

function expectNewGame(store: AppStore) {
  const { stands, units } = store.getState();
  expect(stands.map(({ position }) => position)).toEqual([{ x: 0, y: 0 }]);
  expect(units.map(({ name }) => name)).toEqual(["Unit 1"]);
  expect(store.getHistory()).toMatchObject({ commands: [], step: 0, saved: 0 });
}

describe("writing the autosave", () => {
  it("[autosave.write#after-command] moving A writes one command at step 1, saved 0", () => {
    const storage = fakeStorage();
    const { store } = autosaving(storage);

    const command = moveA(store, 100);

    expect(autosaved(storage)).toMatchObject({ file: { commands: [command], step: 1 }, saved: 0 });
  });

  it("[autosave.write#after-command] undo, redo, save and new game each write the autosave", () => {
    const storage = fakeStorage();
    const { store } = autosaving(storage);
    moveA(store, 100);

    store.undo();
    expect(autosaved(storage).file.step).toBe(0);
    store.redo();
    expect(autosaved(storage).file.step).toBe(1);
    store.markSaved();
    expect(autosaved(storage).saved).toBe(1);

    const initial = createNewGame();
    store.load({ history: startHistory(initial), states: [initial] });
    const { file, saved } = autosaved(storage);
    expect(file.commands).toEqual([]);
    expect(file.step).toBe(0);
    expect(saved).toBe(0);
  });

  it("[autosave.write#full] a full storage warns once and A still moves", () => {
    const storage = fakeStorage();
    storage.setItem = () => {
      throw new Error("The quota has been exceeded.");
    };
    const { store, warnings } = autosaving(storage);

    moveA(store, 100);
    moveA(store, 200);

    expect(warnings).toEqual([STORAGE_FULL_MESSAGE]);
    expect(store.getState().stands[0]?.position).toEqual({ x: 200, y: 0 });
  });
});

describe("restoring the autosave", () => {
  it("[autosave.restore#missing] with no autosave a new game starts, with no message", () => {
    const { store, message } = storeFromAutosave(fakeStorage());

    expectNewGame(store);
    expect(message).toBeUndefined();
  });

  it("[autosave.restore#invalid] an unreadable autosave starts a new game with the message", () => {
    const { store, message } = storeFromAutosave(fakeStorage([[AUTOSAVE_KEY, '{"file":1}']]));

    expectNewGame(store);
    expect(message).toBe(RESTORE_FAILED_MESSAGE);
  });
});
