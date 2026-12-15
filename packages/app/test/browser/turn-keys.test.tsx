import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "../../src/renderer/scene-access.ts";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

function selection(): readonly string[] {
  return window.__wargaming?.getSelection() ?? [];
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

  async function click(id: string, modifier?: "Shift") {
    const stand = store.getState().stands.find((s) => s.id === id);
    if (modifier !== undefined) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, stand?.position ?? { x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    if (modifier !== undefined) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  async function showNewGameSelected() {
    await show(createNewGame());
    const id = store.getState().stands[0]?.id ?? "";
    await click(id);
    expect(selection()).toEqual([id]);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
  });

  it("[rotate.keys#steps] E, Q, Q and Shift+E each apply one stand.rotate: 150, 0, 3450, 3460", async () => {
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
    expect(window.__wargaming?.lastCommandType()).toBe("stand.rotate");
  });

  it("[rotate.keys#steps] each key repeat turns once more", async () => {
    await showNewGameSelected();

    for (const repeat of [false, true, true]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", repeat }));
    }

    expect(commandCount()).toBe(3);
    expect(facing()).toBe(450);
  });

  it("[rotate.keys#several] E with two stands selected applies no command", async () => {
    await show({
      table: { width: 1829, depth: 1219 },
      stands: [rectStand(A, 0), rectStand(B, -200)],
    } as GameState);
    await click(A);
    await click(B, "Shift");
    expect(selection()).toEqual([A, B]);

    await userEvent.keyboard("{KeyE}");

    expect(commandCount()).toBe(0);
  });

  it("[rotate.keys#azerty] the key in the physical Q position, labelled A, turns to 3450", async () => {
    await showNewGameSelected();

    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { code: "KeyQ", key: "a", bubbles: true }),
    );

    expect(facing()).toBe(3450);
  });

  it("[rotate.keys] E does nothing while a dialog is open", async () => {
    await showNewGameSelected();
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.dataset.state = "open";
    document.body.append(dialog);

    await userEvent.keyboard("{KeyE}");
    dialog.remove();

    expect(commandCount()).toBe(0);
  });

  it("[rotate.keys] E does nothing inside a form control", async () => {
    await showNewGameSelected();
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();

    await userEvent.keyboard("{KeyE}");
    input.remove();

    expect(commandCount()).toBe(0);
  });
});
