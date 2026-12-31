import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { type Camera, type Object3D, Quaternion, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

/** A new game whose stand has `wounds` wounds. */
function woundedGame(wounds: number): GameState {
  const game = createNewGame();
  return { ...game, stands: game.stands.map((stand) => ({ ...stand, wounds })) };
}

function object(name: string): Object3D | undefined {
  return getScene()?.getObjectByName(name);
}

/** Where an object is drawn, as a table point rounded to 0.1 mm; null when it doesn't exist. */
function drawnAt(name: string): TablePoint | null {
  const found = object(name);
  if (found === undefined) {
    return null;
  }
  const at = found.getWorldPosition(new Vector3());
  return { x: Math.round(at.x * 10) / 10 + 0, y: Math.round(-at.z * 10) / 10 + 0 };
}

/** The angle between how two objects are turned, in radians. */
function turnBetween(a: string, b: string): number {
  const first = object(a)?.getWorldQuaternion(new Quaternion());
  const second = object(b)?.getWorldQuaternion(new Quaternion());
  return first === undefined || second === undefined ? Number.NaN : first.angleTo(second);
}

describe("wound pips", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState): Promise<Stand> {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    const [stand] = game.stands;
    if (stand === undefined) {
      throw new Error("No stand in the game");
    }
    await expect.poll(() => object(`stand:${stand.id}`)).toBeTruthy();
    return stand;
  }

  function over(point: TablePoint): ScreenPoint {
    return pixelOf(view, point);
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[token.pips#show] a stand with 2 wounds shows a pip at its centre until set to 0", async () => {
    const { id } = await show(woundedGame(2));

    await expect.poll(() => drawnAt(`stand-wounds:${id}`)).toEqual({ x: 0, y: 0 });
    expect(object(`stand-wounds:${id}`)?.userData.shown).toBe("2");

    expect(store.dispatch({ type: "stand.set-wounds", args: { standId: id, wounds: 0 } }).ok).toBe(
      true,
    );
    await frames(2);
    await expect.poll(() => object(`stand-wounds:${id}`)).toBeUndefined();
  });

  it("[token.pips] a stand without wounds has no pip", async () => {
    const { id } = await show(createNewGame());

    await frames(2);
    expect(object(`stand-wounds:${id}`)).toBeUndefined();
  });

  it("[token.pips] the pip moves with the stand's drag preview", async () => {
    const { id } = await show(woundedGame(1));
    await expect.poll(() => drawnAt(`stand-wounds:${id}`)).toEqual({ x: 0, y: 0 });

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 200, y: 0 }) },
    ]);

    await expect.poll(() => drawnAt(`stand:${id}`)?.x ?? 0).toBeGreaterThan(150);
    expect(drawnAt(`stand-wounds:${id}`)).toEqual(drawnAt(`stand:${id}`));
    expect(store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[token.pips] the pip turns with the stand's turn preview", async () => {
    const { id } = await show(woundedGame(1));
    await userEvent.pointer({
      target: canvasElement(),
      coords: over({ x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => object("rotate-handle")?.visible).toBe(true);

    const handle = object("rotate-handle")?.getWorldPosition(new Vector3()) ?? new Vector3();
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: handle.x, y: -handle.z }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: -60, y: 0 }) },
    ]);

    await expect
      .poll(() =>
        object(`stand:${id}`)?.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion()),
      )
      .toBeGreaterThan(0.5);
    expect(turnBetween(`stand-wounds:${id}`, `stand:${id}`)).toBeLessThan(1e-6);
    expect(store.getState().stands[0]?.facing).toBe(0);
  });
});
