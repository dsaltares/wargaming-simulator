import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import type { AppStore } from "#/shell/app-store.ts";
import {
  AUTOSAVE_KEY,
  type AutosaveStorage,
  RESTORE_FAILED_MESSAGE,
  STORAGE_FULL_MESSAGE,
  storeFromAutosave,
} from "#/shell/autosave.ts";
import type { GameFiles } from "#/shell/file-io.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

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

function fullStorage(): FakeStorage {
  const storage = fakeStorage();
  storage.setItem = () => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
  };
  return storage;
}

const NO_FILES: GameFiles = {
  download: () => {},
  pick: () => Promise.resolve(null),
  now: () => new Date(2026, 11, 16, 9, 5),
};
const shownToasts = () =>
  [...document.querySelectorAll("[data-sonner-toast]")].map((shown) => shown.textContent);

describe("the autosave", () => {
  let store: AppStore;

  async function show(storage: FakeStorage) {
    await resetTheme();
    const restored = storeFromAutosave(storage);
    store = restored.store;
    await render(
      <App
        store={store}
        platform="Windows"
        files={NO_FILES}
        autosave={storage}
        restoreMessage={restored.message}
      />,
    );
    await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standA()}`)).toBeTruthy();
  }

  // Sonner keeps its toasts across mounts; clear them so each test sees only its own.
  afterEach(async () => {
    toast.dismiss();
    await expect.poll(shownToasts).toEqual([]);
  });

  function standA(): string {
    return store.getState().stands[0]?.id ?? "";
  }

  function moveA(x: number) {
    const result = store.dispatch({
      type: "stand.move",
      args: { standId: standA(), to: { x, y: 0 } },
    });
    expect(result.ok).toBe(true);
  }

  function expectNewGame() {
    const { stands, units } = store.getState();
    expect(stands.map(({ position }) => position)).toEqual([{ x: 0, y: 0 }]);
    expect(units.map(({ name }) => name)).toEqual(["Unit 1"]);
    expect(store.getHistory()).toMatchObject({ commands: [], step: 0, saved: 0 });
  }

  it("[autosave.write#full] a full storage shows its message once and A still moves", async () => {
    await show(fullStorage());

    moveA(100);
    moveA(200);

    await expect.element(page.getByText(STORAGE_FULL_MESSAGE)).toBeVisible();
    expect(shownToasts()).toEqual([STORAGE_FULL_MESSAGE]);
    expect(store.getState().stands[0]?.position).toEqual({ x: 200, y: 0 });
  });

  it("[autosave.restore#invalid] an unreadable autosave shows a new game and the message", async () => {
    await show(fakeStorage([[AUTOSAVE_KEY, '{"file":1}']]));

    await expect.element(page.getByText(RESTORE_FAILED_MESSAGE)).toBeVisible();
    expect(shownToasts()).toEqual([RESTORE_FAILED_MESSAGE]);
    expectNewGame();
  });
});
