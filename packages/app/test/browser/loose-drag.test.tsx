import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { clampTableOffset } from "@wargaming/core/model/table-offset.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { Selection } from "#/logic/selection.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf, tablePointAt } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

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

/** A new game with the given loose tokens. */
function newGameWith(...looseTokens: LooseToken[]): GameState {
  return { ...createNewGame(), looseTokens };
}

/** The game of `loose.select#click`: `O` at (200, 0) and `X` at (-200, 0). */
const clickGame = () =>
  newGameWith(
    { id: O, kind: "objective", position: { x: 200, y: 0 } },
    { id: X, kind: "blast", position: { x: -200, y: 0 } },
  );

/** Where a token's disc is drawn, in core axes. */
function drawnAt(id: string): TablePoint {
  const disc = getScene()?.getObjectByName(`loose:${id}`);
  if (disc === undefined) {
    throw new Error(`loose:${id} is not drawn`);
  }
  return { x: disc.position.x, y: -disc.position.z };
}

function expectNear(actual: TablePoint, expected: TablePoint, within = 1) {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(within);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(within);
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

describe("dragging loose tokens", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, selection: Selection) {
    await resetTheme();
    store = createAppStore(game);
    await render(
      <App store={store} selection={createSelectionStore(selection)} platform="Windows" />,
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

  /** Presses on `from` and moves through each point, the button still held. */
  async function pressAndMove(from: TablePoint, ...through: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over(from), keys: "[MouseLeft>]" },
      ...through.map((point) => ({ target, coords: over(point) })),
    ]);
    await frames(2);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[loose.drag#move] dragging the unselected X to (-100, 100) applies one loose.move and selects X", async () => {
    const game = clickGame();
    await show(game, { kind: "units", ids: [game.units[0]?.id ?? ""] });

    await pressAndMove(tokenAt(X), { x: -150, y: 50 }, { x: -100, y: 100 });
    expectNear(drawnAt(X), { x: -100, y: 100 });
    expect(bridge().commandCount()).toBe(0);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().getHistory().commands).toEqual([
      { type: "loose.move", args: { tokenIds: [X], by: expect.any(Object) } },
    ]);
    expectNear(tokenAt(X), { x: -100, y: 100 });
    expect(Number.isInteger(tokenAt(X).x) && Number.isInteger(tokenAt(X).y)).toBe(true);
    expect(tokenAt(O)).toEqual({ x: 200, y: 0 });
    expect(bridge().getSelection()).toEqual(loose(X));
  });

  it("[loose.drag#two] dragging X over A to (0, 0) moves O and X together, A stays", async () => {
    await show(clickGame(), loose(O, X));
    const standA = store.getState().stands[0]?.position;

    await pressAndMove(tokenAt(X), { x: -100, y: 0 }, { x: 0, y: 0 });
    expectNear(drawnAt(O), { x: 400, y: 0 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(bridge().commandCount()).toBe(1);
    const [command] = bridge().getHistory().commands;
    expect(command).toMatchObject({ type: "loose.move", args: { tokenIds: [O, X] } });
    expectNear(tokenAt(X), { x: 0, y: 0 });
    expect(tokenAt(O)).toEqual({ x: tokenAt(X).x + 400, y: tokenAt(X).y });
    expect(store.getState().stands[0]?.position).toEqual(standA);
    expect(bridge().getSelection()).toEqual(loose(O, X));
  });

  it("[loose.drag#escape] Escape cancels: no command and X is drawn at (-200, 0) again", async () => {
    await show(clickGame(), loose());

    await pressAndMove(tokenAt(X), { x: -100, y: 0 });
    expectNear(drawnAt(X), { x: -100, y: 0 });
    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);

    expect(bridge().commandCount()).toBe(0);
    expect(drawnAt(X)).toEqual({ x: -200, y: 0 });
    expect(tokenAt(X)).toEqual({ x: -200, y: 0 });
  });

  it("[loose.drag#escape] a release without movement applies nothing", async () => {
    await show(clickGame(), loose());

    await userEvent.pointer({
      target: canvasElement(),
      coords: over(tokenAt(X)),
      keys: "[MouseLeft]",
    });
    await frames(2);

    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getSelection()).toEqual(loose(X));
  });

  it("[drag.cursor#loose] the cursor goes grab, grabbing, then default", async () => {
    await show(newGameWith({ id: O, kind: "objective", position: { x: 200, y: 0 } }), loose());
    const target = canvasElement();
    const seen: string[] = [];

    await userEvent.pointer({ target, coords: over({ x: 200, y: 0 }) });
    seen.push(cursor());
    await pressAndMove({ x: 200, y: 0 }, { x: 300, y: 0 });
    seen.push(cursor());
    // Past the east edge the token stops at the edge, so the pointer is off every token.
    await userEvent.pointer({ target, coords: over({ x: 980, y: 0 }) });
    await frames(2);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    seen.push(cursor());

    expect(seen).toEqual(["grab", "grabbing", "default"]);
    expect(bridge().commandCount()).toBe(1);
  });

  it("[camera.edge-pan#loose-drag] dragging a token to the right edge pans east, the token following", async () => {
    await show(newGameWith({ id: O, kind: "objective", position: { x: 0, y: 0 } }), loose());
    bridge().setCamera({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    await frames(2);
    // A press on the token's rim, clear of the stand at (0, 0).
    const pressed = { x: 0, y: 17 };
    const { width, height } = canvasElement().getBoundingClientRect();
    const edge = { x: width - 10, y: height / 2 };
    const target = canvasElement();
    const grabbed = tablePointAt(view, over(pressed)) ?? pressed;

    await userEvent.pointer([
      { target, coords: over(pressed), keys: "[MouseLeft>]" },
      { target, coords: edge },
    ]);

    await expect.poll(() => bridge().getCamera().focus.x, { timeout: 5000 }).toBeGreaterThan(100);
    // Read in one go, between frames: the camera and the drag both stepped in the last one.
    const under = tablePointAt(view, edge) ?? grabbed;
    const by = { x: under.x - grabbed.x, y: under.y - grabbed.y };
    const expected = clampTableOffset(store.getState().table, [{ x: 0, y: 0 }], by);
    expectNear(drawnAt(O), expected, 2);
    expect(bridge().commandCount()).toBe(0);
  });
});
