import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { facingsNearMidpoint } from "@wargaming/core/test/trig-margin.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "../../src/renderer/camera-store.ts";
import { App } from "../../src/shell/app.tsx";
import { createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf, wheelAt } from "./view-helpers.ts";

const TOLERANCE_MM = 2;
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const HOLD_MS = 500;

function hold(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await expect.poll(() => store.getState().stands[0]?.position.x).toBeGreaterThan(0);
    const position = store.getState().stands[0]?.position ?? { x: Number.NaN, y: Number.NaN };
    expect(Math.abs(position.x - 300)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(Math.abs(position.y)).toBeLessThanOrEqual(TOLERANCE_MM);

    await userEvent.keyboard("{KeyE}");
    expect(store.getState().stands[0]?.facing).toBe(150);

    const before = camera.getParams();
    const { width, height } = target.getBoundingClientRect();
    wheelAt({ x: width / 2, y: height / 2 }, { deltaY: -100 });
    await expect.poll(() => camera.getParams().distance).toBeLessThan(before.distance);

    const zoomed = camera.getParams();
    await userEvent.keyboard("{KeyW>}");
    await hold(HOLD_MS);
    await userEvent.keyboard("{/KeyW}");
    expect(camera.getParams().focus.y).toBeGreaterThan(zoomed.focus.y);

    expect(errors).toEqual([]);
  });

  it('[shell.browsers#engines] a ruler between two stands reads 3.5"', async () => {
    const game = {
      table: { width: 1829, depth: 1219 },
      stands: [
        {
          id: A,
          base: { shape: "rect", width: 25, depth: 25 },
          position: { x: 0, y: 0 },
          facing: 0,
        },
        { id: B, base: { shape: "round", diameter: 25 }, position: { x: 114, y: 0 }, facing: 0 },
      ],
    } as GameState;
    await render(<App store={createAppStore(game)} />);
    const view = await mountedCamera();
    await userEvent.keyboard("{KeyM}");

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 114, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);

    await expect.element(page.getByTestId("measure-label")).toHaveTextContent('3.5"');
    expect(errors).toEqual([]);
  });

  it("[state.trig#margin] this engine's sines and cosines lie far from every rounding midpoint", () => {
    expect(facingsNearMidpoint()).toEqual([]);
  });
});
