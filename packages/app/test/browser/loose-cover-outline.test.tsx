import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withLooseTokens } from "@wargaming/core/model/loose-tokens.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "CoverAXXXXXXXXXXXXXXX";
const B = "CoverBXXXXXXXXXXXXXXX";
const C = "CoverCXXXXXXXXXXXXXXX";
const X = "CoverXXXXXXXXXXXXXXXX";

/** The game of `loose.cover#blast`. */
const coverGame = (): GameState =>
  withLooseTokens(
    tableWith(
      standAt(A, SQUARE_25, 30, 0),
      standAt(B, SQUARE_25, 0, 32.5),
      standAt(C, SQUARE_25, -31, -31),
    ),
    [{ id: X, kind: "blast", position: { x: 0, y: 0 } }],
  );

/** The names of the `stand-covered:` objects in the scene, sorted. */
function coveredOutlines(): string[] {
  const names: string[] = [];
  getScene()?.traverse(({ name }) => {
    if (name.startsWith("stand-covered:")) {
      names.push(name);
    }
  });
  return names.sort();
}

/** Where an object is drawn, in core axes. */
function drawnAt(name: string): TablePoint {
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`${name} is not drawn`);
  }
  return { x: object.position.x, y: -object.position.z };
}

describe("covered stand outlines", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`loose:${X}`)).toBeTruthy();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  /** Presses on `from` and moves through each point, the button still held. */
  async function pressAndMove(from: TablePoint, ...through: TablePoint[]) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
      ...through.map((point) => ({ target, coords: pixelOf(view, point) })),
    ]);
    await frames(2);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[loose.cover-outline#show] outlines A, then B once X is moved by (0, 50)", async () => {
    await show(coverGame());
    await frames(1);
    const seen = [coveredOutlines()];

    expect(
      store.dispatch({ type: "loose.move", args: { tokenIds: [X], by: { x: 0, y: 50 } } }).ok,
    ).toBe(true);
    await frames(1);
    seen.push(coveredOutlines());

    expect(seen).toEqual([[`stand-covered:${A}`], [`stand-covered:${B}`]]);
  });

  it("[loose.cover-outline#drag] dragging X to (0, 50) outlines B while the button is held", async () => {
    await show(coverGame());

    await pressAndMove({ x: 0, y: 0 }, { x: 0, y: 25 }, { x: 0, y: 50 });

    expect(store.getState().looseTokens?.[0]?.position).toEqual({ x: 0, y: 0 });
    expect(coveredOutlines()).toEqual([`stand-covered:${B}`]);
  });

  it("[loose.cover-outline#drag] dragging C onto X outlines it where the preview draws it", async () => {
    await show(coverGame());

    await pressAndMove({ x: -31, y: -31 }, { x: -20, y: -20 }, { x: -10, y: -10 });

    expect(coveredOutlines()).toEqual([`stand-covered:${A}`, `stand-covered:${C}`].sort());
    const outline = drawnAt(`stand-covered:${C}`);
    const stand = drawnAt(`stand:${C}`);
    expect(Math.abs(outline.x - stand.x)).toBeLessThan(0.01);
    expect(Math.abs(outline.y - stand.y)).toBeLessThan(0.01);
    expect(Math.abs(stand.x + 10)).toBeLessThan(1);
  });
});
