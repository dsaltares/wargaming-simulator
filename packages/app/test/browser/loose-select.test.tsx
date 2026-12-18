import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { WHEEL_HANDLE_NAMES } from "#/renderer/rotate-handle.tsx";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };
type Modifier = "Shift";

const O = "L1ooseXq8_Pw3rTz-k7L5";
const X = "B1astXXq8_Pw3rTz-k7L5";

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const loose = (...ids: string[]): Selection => ({ kind: "loose", ids });

/** A new game with the objective `O` and the blast `X` at the given points. */
function newGameWith(o: TablePoint, x?: TablePoint): GameState {
  const looseTokens: LooseToken[] = [{ id: O, kind: "objective", position: o }];
  if (x !== undefined) {
    looseTokens.push({ id: X, kind: "blast", position: x });
  }
  return { ...createNewGame(), looseTokens };
}

/** The game of `loose.select#click`: `O` at (200, 0) and `X` at (-200, 0). */
const clickGame = () => newGameWith({ x: 200, y: 0 }, { x: -200, y: 0 });

/** The names of the scene objects whose name starts with `prefix` and that are drawn. */
function shownNamed(prefix: string): string[] {
  const names: string[] = [];
  getScene()?.traverseVisible((object) => {
    if (object.name.startsWith(prefix)) {
      names.push(object.name);
    }
  });
  return names;
}

describe("selecting loose tokens", () => {
  let store: AppStore;
  let view: Camera;
  let unitA: string;

  function initialSelection(selected: "unit" | "nothing" | readonly string[]): Selection {
    if (selected === "nothing") {
      return NOTHING_SELECTED;
    }
    return selected === "unit" ? { kind: "units", ids: [unitA] } : loose(...selected);
  }

  async function show(game: GameState, selected: "unit" | "nothing" | readonly string[]) {
    await resetTheme();
    store = createAppStore(game);
    unitA = game.units[0]?.id ?? "";
    await render(
      <App
        store={store}
        selection={createSelectionStore(initialSelection(selected))}
        platform="Windows"
      />,
    );
    view = await mountedCamera();
    for (const { id } of game.looseTokens ?? []) {
      await expect.poll(() => getScene()?.getObjectByName(`loose:${id}`)).toBeTruthy();
    }
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  const over = (point: TablePoint) => pixelOf(view, point);

  function tokenAt(id: string): TablePoint {
    return (
      store.getState().looseTokens?.find((token) => token.id === id)?.position ?? {
        x: Number.NaN,
        y: Number.NaN,
      }
    );
  }

  /** A left press and release without moving, over a table point, with `modifiers` held. */
  async function clickAt(point: TablePoint, ...modifiers: Modifier[]) {
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await userEvent.pointer({ target: canvasElement(), coords: over(point), keys: "[MouseLeft]" });
    for (const modifier of modifiers) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  const click = (id: string, ...modifiers: Modifier[]) => clickAt(tokenAt(id), ...modifiers);

  const toolbarButton = (name: string) =>
    page.getByRole("toolbar").getByRole("button", { name, exact: true });

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.keyboard("{/Shift}{/Control}");
  });

  it("[loose.select#click] clicks and Shift+clicks build a token selection that a stand replaces", async () => {
    await show(clickGame(), "unit");
    const standA = store.getState().stands[0]?.position ?? { x: 0, y: 0 };
    const seen: Selection[] = [];

    await click(O);
    seen.push(bridge().getSelection());
    await click(X, "Shift");
    seen.push(bridge().getSelection());
    await click(O, "Shift");
    seen.push(bridge().getSelection());
    await clickAt(standA);
    seen.push(bridge().getSelection());
    await click(O, "Shift");
    seen.push(bridge().getSelection());

    expect(seen).toEqual([
      loose(O),
      loose(O, X),
      loose(X),
      { kind: "units", ids: [unitA] },
      loose(O),
    ]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[loose.select#under-stand] a stand on a token wins, the token's uncovered rim picks it", async () => {
    await show(newGameWith({ x: 0, y: 0 }), "nothing");

    await clickAt({ x: 0, y: 0 });
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [unitA] });

    await clickAt({ x: 0, y: 17 });
    expect(bridge().getSelection()).toEqual(loose(O));
  });

  it("the cursor grabs over a token, not over empty table", async () => {
    await show(clickGame(), "nothing");
    const target = canvasElement();

    await userEvent.pointer({ target, coords: over({ x: -500, y: 300 }) });
    expect(target.style.cursor).toBe("default");
    await userEvent.pointer({ target, coords: over(tokenAt(O)) });
    expect(target.style.cursor).toBe("grab");
  });

  it("[loose.select#box-and-all] a Shift box around a token clears the tokens; Ctrl+A selects A's unit", async () => {
    await show(clickGame(), [O, X]);
    const target = canvasElement();

    await userEvent.keyboard("{Shift>}");
    await userEvent.pointer([
      { target, coords: over({ x: 150, y: 50 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 250, y: -50 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await userEvent.keyboard("{/Shift}");
    expect(bridge().getSelection().ids).toEqual([]);

    await click(O);
    expect(bridge().getSelection()).toEqual(loose(O));
    await userEvent.keyboard("{Control>}a{/Control}");

    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [unitA] });
    expect(bridge().commandCount()).toBe(0);
  });

  it("[loose.select#box-and-all] a press on a token starts no box", async () => {
    await show(clickGame(), "nothing");
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: over(tokenAt(O)), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 300, y: -100 }) },
    ]);

    expect(bridge().getSelectionBox()).toBeNull();
  });

  it("[loose.select#modes] the Ruler and terrain mode don't select tokens", async () => {
    await show(clickGame(), "nothing");

    await userEvent.click(toolbarButton("Ruler"));
    await click(O);
    expect(bridge().getSelection().ids).toEqual([]);
    await userEvent.click(toolbarButton("Ruler"));
    await userEvent.click(toolbarButton("Terrain"));
    await click(O);

    expect(bridge().getSelection().ids).toEqual([]);
  });

  it("[loose.highlight#outline] one selected token is outlined, shows no handle, and E applies nothing", async () => {
    await show(clickGame(), [O]);

    await frames(2);
    await expect.poll(() => shownNamed("loose-selected:")).toEqual([`loose-selected:${O}`]);
    await userEvent.keyboard("{KeyE}");
    await frames(2);

    expect(shownNamed("stand-selected:")).toEqual([]);
    expect(shownNamed("rotate-handle")).toEqual([]);
    expect(WHEEL_HANDLE_NAMES.flatMap((name) => shownNamed(name))).toEqual([]);
    expect(bridge().commandCount()).toBe(0);
  });

  it("[loose.highlight#outline] the outline follows the selection", async () => {
    await show(clickGame(), "nothing");
    expect(shownNamed("loose-selected:")).toEqual([]);

    await click(O);
    await click(X, "Shift");
    await expect
      .poll(() => shownNamed("loose-selected:").sort())
      .toEqual([`loose-selected:${O}`, `loose-selected:${X}`].sort());
    await clickAt({ x: -500, y: 300 });

    await expect.poll(() => shownNamed("loose-selected:")).toEqual([]);
  });
});
