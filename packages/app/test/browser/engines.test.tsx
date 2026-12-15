import { createGameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "../../src/renderer/camera-store.ts";
import { App } from "../../src/shell/app.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf, wheelAt } from "./view-helpers.ts";

const TOLERANCE_MM = 2;
const HOLD_MS = 500;

/** Facings whose unrounded sine or cosine, scaled by 10⁹, lies within 10⁻⁴ of a k + 0.5. */
function facingsNearMidpoint(): number[] {
  const nearMidpoint = (value: number) => {
    const scaled = value * 1e9;
    return Math.abs(scaled - Math.floor(scaled) - 0.5) < 1e-4;
  };
  return Array.from({ length: 3600 }, (_, facing) => facing).filter((facing) => {
    const radians = (facing * Math.PI) / 1800;
    return nearMidpoint(Math.sin(radians)) || nearMidpoint(Math.cos(radians));
  });
}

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

  it("[shell.browsers#engines] drag, wheel and W work with no console errors", async () => {
    const store = createGameStore(createNewGame());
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

  it("[state.trig#margin] this engine's sines and cosines lie far from every rounding midpoint", () => {
    expect(facingsNearMidpoint()).toEqual([]);
  });
});
