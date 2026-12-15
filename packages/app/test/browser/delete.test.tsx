import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "../../src/logic/selection.ts";
import { getScene } from "../../src/renderer/scene-access.ts";
import { createSelectionStore } from "../../src/renderer/selection-store.ts";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

function game(...stands: [string, number][]): GameState {
  return {
    table: { width: 1829, depth: 1219 },
    stands: stands.map(([id, x]) => rectStand(id, x)),
  } as GameState;
}

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const deleteButton = () => page.getByRole("toolbar").getByRole("button", { name: "Delete" });
const standIds = (store: AppStore) => store.getState().stands.map(({ id }) => id);

describe("deleting the selected stands", () => {
  let store: AppStore;
  let view: Camera;

  async function show(state: GameState, selected: Selection = []) {
    await resetTheme();
    store = createAppStore(state);
    await render(<App store={store} selection={createSelectionStore(selected)} />);
    view = await mountedCamera();
    for (const { id } of state.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  async function click(id: string) {
    const stand = store.getState().stands.find((s) => s.id === id);
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
  }

  it("[delete.selected#button] Delete applies one stands.remove naming A and C, leaving B", async () => {
    await show(game([A, 0], [B, -200], [C, 200]), [A, C]);
    const removed: unknown[] = [];
    store.onApplied((command) => removed.push(command));

    await userEvent.click(deleteButton());

    expect(removed).toEqual([{ type: "stands.remove", args: { standIds: [A, C] } }]);
    expect(standIds(store)).toEqual([B]);
    expect(bridge().getSelection()).toEqual([]);
    await expect.element(deleteButton()).toBeDisabled();
  });

  it("[delete.selected#keys] Backspace, then a click on B and Delete, remove every stand", async () => {
    await show(game([A, 0], [B, -200]), [A]);

    await userEvent.keyboard("{Backspace}");
    expect(standIds(store)).toEqual([B]);
    await click(B);
    expect(bridge().getSelection()).toEqual([B]);
    await userEvent.keyboard("{Delete}");

    expect(bridge().commandCount()).toBe(2);
    expect(bridge().lastCommandType()).toBe("stands.remove");
    expect(store.getState().stands).toEqual([]);
  });

  it("[delete.selected#nothing] with nothing selected the button is disabled and Delete does nothing", async () => {
    await show(createNewGame());

    await expect.element(deleteButton()).toBeDisabled();
    await userEvent.keyboard("{Delete}");

    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().stands).toHaveLength(1);
  });

  it("[delete.selected#dialog] Backspace in the custom dialog's Width field deletes nothing", async () => {
    const state = createNewGame();
    const id = state.stands[0]?.id ?? "";
    await show(state, [id]);
    await userEvent.click(page.getByRole("button", { name: "Add stand" }));
    await userEvent.click(page.getByRole("menuitem", { name: "Custom…" }));
    const width = page.getByRole("dialog", { name: "Custom stand" }).getByLabelText("Width");

    await userEvent.fill(width, "40");
    await userEvent.keyboard("{Backspace}");

    await expect.element(width).toHaveValue("4");
    expect(bridge().commandCount()).toBe(0);
    expect(standIds(store)).toEqual([id]);
    expect(bridge().getSelection()).toEqual([id]);
  });

  it("[delete.selected] Delete does nothing while the Add stand menu is open", async () => {
    await show(game([A, 0]), [A]);
    await userEvent.click(page.getByRole("button", { name: "Add stand" }));
    await expect.element(page.getByRole("menu")).toBeVisible();

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", code: "Delete" }));

    expect(bridge().commandCount()).toBe(0);
    await userEvent.keyboard("{Escape}");
  });
});
