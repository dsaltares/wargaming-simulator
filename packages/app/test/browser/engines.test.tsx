import { createNewGame } from "@wargaming/core/new-game.ts";
import { hashState } from "@wargaming/core/shared/state-hash.ts";
import { newGame, standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { facingsNearMidpoint } from "@wargaming/core/test/trig-margin.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { dragOver, showMeasuring } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  mountedCamera,
  pixelOf,
  untilStandHovered,
  wheelAt,
} from "./view-helpers.ts";

const TOLERANCE_MM = 2;
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
// WebKit and Firefox under CI load can take longer than poll's 1 s default.
const SLOW_ENGINE = { timeout: 5000 };

describe("browser engines", () => {
  const errors: unknown[] = [];
  const recordError = (event: ErrorEvent) => errors.push(event.error ?? event.message);

  beforeEach(async () => {
    errors.length = 0;
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => errors.push(args));
    window.addEventListener("error", recordError);
    await resetTheme();
  });

  afterEach(() => {
    window.removeEventListener("error", recordError);
    vi.restoreAllMocks();
  });

  it("[shell.browsers#engines] drag, E, wheel and W work with no console errors", async () => {
    const store = createAppStore(createNewGame());
    const camera = createCameraStore();
    await render(<App store={store} camera={camera} />);
    const view = await mountedCamera();
    await expect.element(page.getByRole("main", { name: "3D view" })).toBeVisible();
    expect(canvasElement().getContext("webgl2")).not.toBeNull();
    const standId = store.getState().stands[0]?.id;
    await expect
      .poll(() => getScene()?.getObjectByName(`stand:${standId}`), SLOW_ENGINE)
      .toBeTruthy();
    await untilStandHovered(view, { x: 0, y: 0 });

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await expect.poll(() => store.getState().stands[0]?.position.x, SLOW_ENGINE).toBeGreaterThan(0);
    const position = store.getState().stands[0]?.position ?? { x: Number.NaN, y: Number.NaN };
    expect(Math.abs(position.x - 300)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(Math.abs(position.y)).toBeLessThanOrEqual(TOLERANCE_MM);

    await userEvent.keyboard("{KeyE}");
    expect(store.getState().stands[0]?.facing).toBe(150);

    const before = camera.getParams();
    const { width, height } = target.getBoundingClientRect();
    wheelAt({ x: width / 2, y: height / 2 }, { deltaY: -100 });
    await expect.poll(() => camera.getParams().distance, SLOW_ENGINE).toBeLessThan(before.distance);

    const zoomed = camera.getParams();
    await userEvent.keyboard("{KeyW>}");
    await expect
      .poll(() => camera.getParams().focus.y, SLOW_ENGINE)
      .toBeGreaterThan(zoomed.focus.y);
    await userEvent.keyboard("{/KeyW}");

    expect(errors).toEqual([]);
  });

  it('[shell.browsers#engines] a ruler between two stands reads 3.5"', async () => {
    const game = tableWith(
      standAt(A, { shape: "rect", width: 25, depth: 25 }, 0),
      standAt(B, { shape: "round", diameter: 25 }, 114),
    );
    const { view } = await showMeasuring(game, {});
    await dragOver(view, { x: 0, y: 0 }, { x: 114, y: 0 });

    await expect.element(page.getByTestId("measure-label")).toHaveTextContent('3.5"');
    expect(errors).toEqual([]);
  });

  it("[state.trig#margin] this engine's sines and cosines lie far from every rounding midpoint", () => {
    expect(facingsNearMidpoint()).toEqual([]);
  });

  it("[online.hash#equal] hashes state.model#example as Node does, and a stand 1 mm further differently", () => {
    const game = newGame();
    const moved = {
      ...game,
      stands: game.stands.map((stand) => ({ ...stand, position: { x: 1, y: 0 } })),
    };
    expect(hashState(game)).toBe("1d32dcee392216");
    expect(hashState(moved)).not.toBe("1d32dcee392216");
  });
});
