import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { type Camera, Quaternion, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const RANK = "rank-00000000000000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const REAR_LEFT: TablePoint = { x: -23.1, y: -23.1 };

/** The rank of `state.wheel-units#right`: 3 files of 25 × 25 mm stands `A`, `B` and `C`. */
function rank(): GameState {
  const unit = unitOf(RANK, [A, B, C], { type: "close-order", files: 3 });
  const members = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25), standAt(C, SQUARE_25, 50)];
  return tableWithUnits({ unit, stands: members });
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

/** The facing the stand is drawn at, in tenths of a degree (0 to 3599), from its forward axis. */
// Euler angles flip past 90°, so the facing is read from where the stand's front points.
function drawnFacing(id: string): number {
  const stand = getScene()?.getObjectByName(`stand:${id}`);
  const forward = new Vector3(0, 0, -1).applyQuaternion(
    stand?.getWorldQuaternion(new Quaternion()) ?? new Quaternion(Number.NaN),
  );
  const degrees = (Math.atan2(forward.x, -forward.z) * 180) / Math.PI;
  return (Math.round(degrees * 10) + 3600) % 3600;
}

function wheelLabel() {
  return page.getByTestId("wheel-label");
}

describe("wheeling with Shift", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, units: "in" | "cm") {
    await resetTheme();
    localStorage.setItem("wargaming.units", `"${units}"`);
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  /** Clicks the first stand and waits for the wheel handles. */
  async function selectFirst(): Promise<string> {
    const [first] = store.getState().stands;
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, first?.position ?? { x: -500, y: 300 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => getScene()?.getObjectByName("wheel-handle:left")?.visible).toBe(true);
    return first?.id ?? "";
  }

  /** Presses the left button over the rear-left wheel handle and moves to over `point`. */
  async function wheelTowards(point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, REAR_LEFT), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, point) },
    ]);
  }

  function facings(): number[] {
    return store.getState().stands.map(({ facing }) => facing);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it('[wheel.snap#inches] a 2.3" wheel is drawn at 446, then 388 reading 2.0" with Shift', async () => {
    await show(rank(), "in");
    await selectFirst();

    await wheelTowards({ x: -23.4, y: 47.3 });
    await expect.poll(() => [A, B, C].map(drawnFacing)).toEqual([446, 446, 446]);
    await expect.element(wheelLabel()).toHaveTextContent('2.3"');
    await userEvent.keyboard("{Shift>}");

    await expect.poll(() => [A, B, C].map(drawnFacing)).toEqual([388, 388, 388]);
    await expect.element(wheelLabel()).toHaveTextContent('2.0"');
    expect(facings()).toEqual([0, 0, 0]);
    expect(commandCount()).toBe(0);
  });

  it("[wheel.snap#centimetres] a 66.0 mm wheel is drawn at 535 reading 7.0 cm", async () => {
    await show(rank(), "cm");
    await selectFirst();
    await userEvent.keyboard("{Shift>}");

    await wheelTowards({ x: -19.5, y: 55.8 });

    await expect.poll(() => [A, B, C].map(drawnFacing)).toEqual([535, 535, 535]);
    await expect.element(wheelLabel()).toHaveTextContent("7.0 cm");
  });

  it('[wheel.snap#back] wheeling back reads 2.0" and applies turn -388', async () => {
    await show(rank(), "in");
    await selectFirst();
    await userEvent.keyboard("{Shift>}");

    await wheelTowards({ x: 7.5, y: -62.2 });
    await expect.poll(() => [A, B, C].map(drawnFacing)).toEqual([3212, 3212, 3212]);
    await expect.element(wheelLabel()).toHaveTextContent('2.0"');
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(store.getHistory().commands.at(-1)).toEqual({
      type: "units.wheel",
      args: { unitIds: [RANK], pivot: "right", turn: -388 },
    });
  });

  it("[wheel.snap#zero] an arc under half an inch is drawn at 0 and applies nothing", async () => {
    await show(rank(), "in");
    await selectFirst();
    await userEvent.keyboard("{Shift>}");

    await wheelTowards({ x: -27.1, y: -11.2 });
    await frames(3);
    expect([A, B, C].map(drawnFacing)).toEqual([0, 0, 0]);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(0);
  });

  it("[wheel.snap#half-turn] a snap past 180° is drawn at 1800 reading 7.9 cm", async () => {
    await show(createNewGame(), "cm");
    const id = await selectFirst();
    await userEvent.keyboard("{Shift>}");

    await wheelTowards({ x: 47.5, y: 48.7 });

    await expect.poll(() => drawnFacing(id)).toBe(1800);
    await expect.element(wheelLabel()).toHaveTextContent("7.9 cm");
  });
});
