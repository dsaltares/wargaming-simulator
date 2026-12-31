import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf, selectedStands } from "./view-helpers.ts";

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

describe("turning with Q and E", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  function facing(): number | undefined {
    return store.getState().stands[0]?.facing;
  }

  async function click(id: string) {
    const stand = store.getState().stands.find((s) => s.id === id);
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
  }

  async function showNewGameSelected() {
    await show(createNewGame());
    const id = store.getState().stands[0]?.id ?? "";
    await click(id);
    expect(selectedStands()).toEqual([id]);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
  });

  it("[rotate.keys#steps] E, Q, Q and Shift+E each apply one unit.rotate: 150, 0, 3450, 3460, and each key repeat once more", async () => {
    await showNewGameSelected();
    const seen: [number, number | undefined][] = [];

    for (const keys of ["{KeyE}", "{KeyQ}", "{KeyQ}", "{Shift>}{KeyE}{/Shift}"]) {
      await userEvent.keyboard(keys);
      seen.push([commandCount(), facing()]);
    }

    expect(seen).toEqual([
      [1, 150],
      [2, 0],
      [3, 3450],
      [4, 3460],
    ]);
    expect(window.__wargaming?.lastCommandType()).toBe("unit.rotate");

    for (const repeat of [false, true, true]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", repeat }));
    }
    expect([commandCount(), facing()]).toEqual([7, 310]);
  });

  it("[rotate.keys] E does nothing while a dialog is open or inside a form control", async () => {
    await showNewGameSelected();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.dataset.state = "open";
    document.body.append(dialog);

    await userEvent.keyboard("{KeyE}");
    dialog.remove();
    expect(commandCount()).toBe(0);

    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    await userEvent.keyboard("{KeyE}");
    input.remove();

    expect(commandCount()).toBe(0);
  });
});
