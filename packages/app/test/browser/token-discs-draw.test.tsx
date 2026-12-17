import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { type Camera, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf, selectedStands } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const TOLERANCE_MM = 2;

/** The game of `token.discs#row`: a new game whose unit has `activated` 1 and `pinned` 3. */
function rowGame(): GameState {
  const game = createNewGame();
  const tokens: UnitToken[] = [
    { kind: "activated", count: 1 },
    { kind: "pinned", count: 3 },
  ];
  return { ...game, units: game.units.map((unit) => ({ ...unit, tokens })) };
}

describe("token discs on the table", () => {
  let store: AppStore;
  let view: Camera;
  let unitId: string;

  async function show(): Promise<void> {
    await resetTheme();
    const game = rowGame();
    unitId = game.units[0]?.id ?? "";
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    await expect.poll(() => discAt("pinned")).not.toBeNull();
  }

  /** Where the unit's disc of a kind is drawn, as a table point; null when it doesn't exist. */
  function discAt(kind: string): TablePoint | null {
    const disc = getScene()?.getObjectByName(`token:${unitId}:${kind}`);
    if (disc === undefined) {
      return null;
    }
    const at = disc.getWorldPosition(new Vector3());
    return { x: at.x, y: -at.z };
  }

  /** How far the disc of a kind is drawn from a table point, in mm. */
  function offFrom(kind: string, point: TablePoint): number {
    const at = discAt(kind);
    return at === null ? Number.POSITIVE_INFINITY : Math.hypot(at.x - point.x, at.y - point.y);
  }

  async function press(point: TablePoint, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, point), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

  async function clickAt(point: TablePoint) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, point),
      keys: "[MouseLeft]",
    });
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[token.discs-draw#preview] the Activated disc follows the stand's drag preview", async () => {
    await show();

    await press({ x: 0, y: 0 }, { x: 100, y: 0 });

    await expect
      .poll(() => offFrom("activated", { x: 85, y: -30 }))
      .toBeLessThanOrEqual(TOLERANCE_MM);
    expect(store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[token.discs-draw] the discs go back when the drag is cancelled", async () => {
    await show();
    await press({ x: 0, y: 0 }, { x: 100, y: 0 });
    await expect
      .poll(() => offFrom("activated", { x: 85, y: -30 }))
      .toBeLessThanOrEqual(TOLERANCE_MM);

    await userEvent.keyboard("{Escape}");

    await expect.poll(() => offFrom("activated", { x: -15, y: -30 })).toBeLessThan(0.1);
    expect(offFrom("pinned", { x: 15, y: -30 })).toBeLessThan(0.1);
  });

  it("[token.discs-draw] the discs turn with the stand's turn preview", async () => {
    await show();
    await clickAt({ x: 0, y: 0 });
    await expect.poll(() => getScene()?.getObjectByName("rotate-handle")?.visible).toBe(true);
    const handle =
      getScene()?.getObjectByName("rotate-handle")?.getWorldPosition(new Vector3()) ??
      new Vector3();

    await press({ x: handle.x, y: -handle.z }, { x: -100, y: 0 });

    // The handle is behind the stand: pulled west, the stand faces east.
    await expect
      .poll(() => offFrom("activated", { x: -30, y: 15 }))
      .toBeLessThanOrEqual(TOLERANCE_MM);
    expect(offFrom("pinned", { x: -30, y: -15 })).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(store.getState().stands[0]?.facing).toBe(0);
  });

  it("[token.discs-draw#not-picked] clicking the Pinned disc clears the selection", async () => {
    await show();
    await clickAt({ x: 0, y: 0 });
    await expect.poll(selectedStands).toHaveLength(1);

    await clickAt({ x: 15, y: -30 });

    await expect.poll(selectedStands).toEqual([]);
  });
});
