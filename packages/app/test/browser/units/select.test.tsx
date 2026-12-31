import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, drag, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };
const [S1 = "", S2 = "", S5 = ""] = [0, 1, 4].map((i) => REGIMENT_STAND_IDS[i]);

type Modifier = "Shift" | "Control" | "Alt";

function rectStand(id: string, x: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y: 0 }, facing: 0 };
}

/** A game with 25 × 25 mm rect stands at the given x positions, on the 6 × 4 ft table. */
function gameWith(xs: Record<string, number>): GameState {
  return tableWith(...Object.entries(xs).map(([id, x]) => rectStand(id, x) as Stand));
}

function selection(): Selection | undefined {
  return window.__wargaming?.getSelection();
}

const units = (...ids: string[]): Selection => ({ kind: "units", ids });
const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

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

  /** The ID of the unit holding the stand. */
  function unitOf(standId: string): string {
    return store.getState().units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
  }

  /** The selection of the units holding the given stands, in that order. */
  const unitsOf = (...standIds: string[]) => units(...standIds.map(unitOf));

  function standAt(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  /** A left press and release without moving, over a table point, with `modifiers` held. */
  async function clickAt(point: TablePoint, ...modifiers: Modifier[]) {
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  const click = (id: string, ...modifiers: Modifier[]) => clickAt(standAt(id), ...modifiers);

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[select.click#select] clicking A selects only A's unit and applies no command", async () => {
    await show(gameWith({ [A]: 0, [B]: -200 }));
    await click(B);
    expect(selection()).toEqual(unitsOf(B));

    await click(A);

    expect(selection()).toEqual(unitsOf(A));
    expect(commandCount()).toBe(0);
  });

  it("[select.click#empty] clicking empty table clears the selection", async () => {
    const id = await showNewGame();
    await click(id);
    expect(selection()).toEqual(unitsOf(id));

    await clickAt(EMPTY_TABLE);

    expect(selection()?.ids).toEqual([]);
  });

  it("[select.click#empty-drag] a Shift+left-drag on empty table keeps the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await userEvent.keyboard("{Shift>}");
    await drag("MouseLeft", pixelOf(view, EMPTY_TABLE), 200);
    await userEvent.keyboard("{/Shift}");

    expect(selection()).toEqual(unitsOf(id));
    expect(commandCount()).toBe(0);
  });

  it("[select.click#escape] Escape clears the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await userEvent.keyboard("{Escape}");

    expect(selection()?.ids).toEqual([]);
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

    expect(selection()).toEqual(unitsOf(id));
    expect(commandCount()).toBe(0);
  });

  it("[select.click#ctrl] Ctrl+click on the stand selects nothing", async () => {
    const id = await showNewGame();

    await click(id, "Control");

    expect(selection()?.ids).toEqual([]);
  });

  it("[select.click#unit] clicking one stand of a regiment selects the regiment", async () => {
    await show(regimentOfSeven());

    await click(S5);

    expect(selection()).toEqual(units(REGIMENT_UNIT_ID));
  });

  it("[select.click#alt] Alt+click on a regiment's stand selects that stand alone", async () => {
    await show(regimentOfSeven());
    await click(S5);

    await click(S5, "Alt");

    expect(selection()).toEqual(stands(S5));
    expect(commandCount()).toBe(0);
  });

  it("Releasing Alt over the table is kept from the browser's menu bar", async () => {
    await show(regimentOfSeven());
    await userEvent.hover(canvasElement());
    const release = new KeyboardEvent("keyup", { key: "Alt", code: "AltLeft", cancelable: true });

    window.dispatchEvent(release);

    expect(release.defaultPrevented).toBe(true);
  });

  it("[select.toggle#add-remove] Shift+clicks build and trim the selected units", async () => {
    await show(gameWith({ [A]: 0, [B]: -200, [C]: 200 }));
    const seen: (Selection | undefined)[] = [];

    await click(A);
    seen.push(selection());
    await click(B, "Shift");
    seen.push(selection());
    await click(C, "Shift");
    seen.push(selection());
    await click(A, "Shift");
    seen.push(selection());

    expect(seen).toEqual([unitsOf(A), unitsOf(A, B), unitsOf(A, B, C), unitsOf(B, C)]);
    expect(commandCount()).toBe(0);
  });

  it("[select.toggle#empty] Shift+click on empty table keeps the selection", async () => {
    const id = await showNewGame();
    await click(id);

    await clickAt(EMPTY_TABLE, "Shift");

    expect(selection()).toEqual(unitsOf(id));
  });

  it("[select.toggle#stands] Alt+Shift+clicks build and trim a stand selection", async () => {
    await show(regimentOfSeven());
    await click(S5);
    const seen: (Selection | undefined)[] = [];

    await click(S1, "Alt", "Shift");
    seen.push(selection());
    await click(S2, "Alt", "Shift");
    seen.push(selection());
    await click(S1, "Alt", "Shift");
    seen.push(selection());

    expect(seen).toEqual([stands(S1), stands(S1, S2), stands(S2)]);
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

  it("[select.highlight#unit] a selected regiment highlights all its stands; Alt+click only one", async () => {
    await show(regimentOfSeven());

    await click(S5);
    await expect.poll(() => highlighted(...REGIMENT_STAND_IDS)).toEqual(REGIMENT_STAND_IDS);
    await click(S5, "Alt");
    await expect.poll(() => highlighted(...REGIMENT_STAND_IDS)).toEqual([S5]);
  });

  it("[select.highlight#removed-unit] a removed unit leaves the selection", async () => {
    await show(gameWith({ [A]: 0, [B]: -200 }));
    await click(A);
    await click(B, "Shift");
    expect(selection()).toEqual(unitsOf(A, B));
    const [unitA, unitB] = [unitOf(A), unitOf(B)];

    store.dispatch({ type: "units.remove", args: { unitIds: [unitA] } });

    expect(selection()).toEqual(units(unitB));
  });

  it("[select.highlight#removed] a removed stand leaves the selection", async () => {
    await show(regimentOfSeven());
    await click(S1, "Alt");
    await click(S2, "Alt", "Shift");
    expect(selection()).toEqual(stands(S1, S2));

    store.dispatch({ type: "stands.remove", args: { standIds: [S2] } });

    expect(selection()).toEqual(stands(S1));
  });
});
