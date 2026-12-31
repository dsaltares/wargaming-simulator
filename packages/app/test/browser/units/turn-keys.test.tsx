import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { REGIMENT_STAND_IDS, regimentOfSeven, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  mountedCamera,
  pixelOf,
  selectedStands,
} from "#test/browser/view-helpers.ts";

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const S5 = REGIMENT_STAND_IDS[4] ?? "";

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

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

  async function click(id: string, modifier?: "Shift" | "Alt") {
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
    expect(selectedStands()).toEqual([id]);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
  });

  it("[rotate.keys#steps] E, Q, Q and Shift+E each apply one unit.rotate: 150, 0, 3450, 3460", async () => {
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
  });

  it("[rotate.keys#regiment] E turns all seven stands of a regiment to 150", async () => {
    await show(regimentOfSeven());
    await click(S5);

    await userEvent.keyboard("{KeyE}");

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("unit.rotate");
    expect(store.getState().stands.map((s) => s.facing)).toEqual(REGIMENT_STAND_IDS.map(() => 150));
  });

  it("[rotate.keys#regiment-stand] E with one Alt-selected stand of a regiment does nothing", async () => {
    await show(regimentOfSeven());
    await click(S5, "Alt");
    expect(selectedStands()).toEqual([S5]);

    await userEvent.keyboard("{KeyE}");

    expect(commandCount()).toBe(0);
  });

  it("[rotate.keys#steps] each key repeat turns once more", async () => {
    await showNewGameSelected();

    for (const repeat of [false, true, true]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE", key: "e", repeat }));
    }

    expect(commandCount()).toBe(3);
    expect(facing()).toBe(450);
  });

  it("[rotate.keys#several] E with two units facing different ways applies no command", async () => {
    await show(
      tableWith(rectStand(A, 0) as Stand, { ...(rectStand(B, -200) as Stand), facing: 900 }),
    );
    await click(A);
    await click(B, "Shift");
    expect(selectedStands()).toEqual([A, B]);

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
