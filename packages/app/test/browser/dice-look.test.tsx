import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createCameraStore } from "#/renderer/camera-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, drag, mountedCamera, project } from "./view-helpers.ts";

const TRAY_CORNERS = [
  { x: -150, y: -839.5 },
  { x: 150, y: -839.5 },
  { x: -150, y: -639.5 },
  { x: 150, y: -639.5 },
];

// The tray fits the whole view's height exactly, so a corner can land a rounding error outside.
const EDGE_EPSILON = 1e-9;

const panel = () => page.getByRole("complementary", { name: "Dice" });

describe("look at dice", () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[dice.look#framed] Look at dice frames the whole tray at yaw 0 and pitch 20, applying nothing", async () => {
    await page.viewport(1280, 768);
    await resetTheme();
    const store = createAppStore(createNewGame());
    const before = store.getState();
    const camera = createCameraStore();
    await render(<App store={store} camera={camera} />);
    await mountedCamera();
    await userEvent.click(page.getByRole("toolbar").getByRole("button", { name: "Dice" }));
    await expect.element(panel()).toBeVisible();
    await expect.poll(() => canvasElement().getBoundingClientRect().width).toBe(1280);
    expect(canvasElement().getBoundingClientRect().height).toBe(720);

    const start = camera.getParams();
    await userEvent.keyboard("{KeyD>}");
    await expect.poll(() => camera.getParams().focus.x).toBeGreaterThan(start.focus.x);
    await userEvent.keyboard("{/KeyD}");
    await drag("MouseRight", { x: 480, y: 360 }, 100, -50);
    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(30, 3);

    await userEvent.click(panel().getByRole("button", { name: "Look at dice" }));

    await expect.poll(() => camera.getParams().yaw).toBe(0);
    const params = camera.getParams();
    expect(params.pitch).toBe(20);
    expect(params.focus.x).toBeCloseTo(0, 6);
    expect(params.focus.y).toBeCloseTo(-739.5, 6);
    const view = await mountedCamera();
    const corners = TRAY_CORNERS.map((corner) => project(view, corner));
    for (const corner of corners) {
      expect(Math.abs(corner.x)).toBeLessThanOrEqual(1 + EDGE_EPSILON);
      expect(Math.abs(corner.y)).toBeLessThanOrEqual(1 + EDGE_EPSILON);
      expect(corner.z).toBeLessThan(1);
    }
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    const widthShare = (Math.max(...xs) - Math.min(...xs)) / 2;
    const heightShare = (Math.max(...ys) - Math.min(...ys)) / 2;
    expect(Math.max(widthShare, heightShare)).toBeGreaterThanOrEqual(0.85);
    expect(window.__wargaming?.commandCount()).toBe(0);
    expect(store.getState()).toBe(before);
  });
});
