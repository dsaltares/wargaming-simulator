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
import { canvasElement, drag, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

/** A game with 25 × 25 mm rect stands at the given x positions, on the 6 × 4 ft table. */
function gameWith(stands: Record<string, number>): GameState {
  return {
    table: { width: 1829, depth: 1219 },
    stands: Object.entries(stands).map(([id, x]) => rectStand(id, x)),
  } as GameState;
}

function selection(): readonly string[] {
  return window.__wargaming?.getSelection() ?? [];
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

/** Which of the stands have their highlight drawn. */
function highlighted(...ids: string[]): string[] {
  return ids.filter((id) => getScene()?.getObjectByName(`stand-selected:${id}`)?.visible);
}

describe("selecting stands", () => {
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

  async function showNewGame(): Promise<string> {
    await show(createNewGame());
    return store.getState().stands[0]?.id ?? "";
  }

  function standAt(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  /** A left press and release without moving, over a table point, with `modifier` held. */
  async function clickAt(point: TablePoint, modifier?: "Shift" | "Control") {
    if (modifier !== undefined) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
    if (modifier !== undefined) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  const click = (id: string, modifier?: "Shift" | "Control") => clickAt(standAt(id), modifier);

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[select.click#select] clicking A selects only A and applies no command", async () => {
    await show(gameWith({ [A]: 0, [B]: -200 }));
    await click(B);
    expect(selection()).toEqual([B]);

    await click(A);

    expect(selection()).toEqual([A]);
    expect(commandCount()).toBe(0);
  });

  it("[select.click#empty] clicking empty table clears the selection", async () => {
    const id = await showNewGame();
    await click(id);
    expect(selection()).toEqual([id]);

    await clickAt(EMPTY_TABLE);

    expect(selection()).toEqual([]);
  });

  it("[select.click#empty-drag] a left-drag on empty table keeps the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await drag("MouseLeft", pixelOf(view, EMPTY_TABLE), 200);

    expect(selection()).toEqual([id]);
    expect(commandCount()).toBe(0);
  });

  it("[select.click#escape] Escape clears the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await userEvent.keyboard("{Escape}");

    expect(selection()).toEqual([]);
  });

  it("Escape during a drag cancels the drag and keeps the selection", async () => {
    const id = await showNewGame();
    await click(id);
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 150, y: 0 }) },
    ]);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(selection()).toEqual([id]);
    expect(commandCount()).toBe(0);
  });

  it("[select.click#ctrl] Ctrl+click on the stand selects nothing", async () => {
    const id = await showNewGame();

    await click(id, "Control");

    expect(selection()).toEqual([]);
  });

  it("[select.toggle#add-remove] Shift+clicks build and trim the selection", async () => {
    await show(gameWith({ [A]: 0, [B]: -200, [C]: 200 }));
    const seen: (readonly string[])[] = [];

    await click(A);
    seen.push(selection());
    await click(B, "Shift");
    seen.push(selection());
    await click(C, "Shift");
    seen.push(selection());
    await click(A, "Shift");
    seen.push(selection());

    expect(seen).toEqual([[A], [A, B], [A, B, C], [B, C]]);
    expect(commandCount()).toBe(0);
  });

  it("[select.toggle#empty] Shift+click on empty table keeps the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await clickAt(EMPTY_TABLE, "Shift");

    expect(selection()).toEqual([id]);
  });

  it("[select.highlight#drawn] the highlight follows the selection", async () => {
    await show(gameWith({ [A]: 0, [B]: -200 }));
    expect(highlighted(A, B)).toEqual([]);

    await click(A);
    await expect.poll(() => highlighted(A, B)).toEqual([A]);
    await click(B, "Shift");
    await expect.poll(() => highlighted(A, B)).toEqual([A, B]);
    await clickAt(EMPTY_TABLE);
    await expect.poll(() => highlighted(A, B)).toEqual([]);
  });

  it("[select.highlight#drawn] the highlight outlines the base 1.5 mm out", async () => {
    await show(gameWith({ [A]: 0 }));
    await click(A);
    await frames(2);

    const outline = getScene()?.getObjectByName(`stand-selected:${A}`)?.children[0];
    expect(outline?.scale.toArray()).toEqual([28, 28, 1]);
  });

  it("[select.highlight#removed] a removed stand leaves the selection", async () => {
    await show(gameWith({ [A]: 0, [B]: -200 }));
    await click(A);
    await click(B, "Shift");
    expect(selection()).toEqual([A, B]);

    store.dispatch({ type: "stands.remove", args: { standIds: [A] } });

    expect(selection()).toEqual([B]);
  });
});
