import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { App } from "#/shell/app.tsx";
import { createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, drag, mountedCamera, pixelOf, type ScreenPoint } from "./view-helpers.ts";

const TRAY_CORNERS = [
  { x: -1244.5, y: -100 },
  { x: -944.5, y: -100 },
  { x: -1244.5, y: 100 },
  { x: -944.5, y: 100 },
];

const TRAY_CENTRE = { x: -1094.5, y: 0 };
const VIEW_HEIGHT = 752;
// The tray fits the uncovered part's height or width exactly, so a corner can land a rounding
// error outside.
const EDGE_EPSILON = 1e-6;

const panel = () => page.getByRole("complementary", { name: "Dice" });
const toolbarButton = (name: string) => page.getByRole("toolbar").getByRole("button", { name });

/** A new game in a 1280 × 800 window, its camera panned and orbited away from the tray. */
async function movedGame() {
  await page.viewport(1280, 800);
  await resetTheme();
  const store = createAppStore(createNewGame());
  const camera = createCameraStore();
  await render(<App store={store} camera={camera} />);
  await mountedCamera();
  await expect.poll(() => canvasElement().getBoundingClientRect().width).toBe(1280);
  expect(canvasElement().getBoundingClientRect().height).toBe(VIEW_HEIGHT);
  const start = camera.getParams();
  await userEvent.keyboard("{KeyD>}");
  await expect.poll(() => camera.getParams().focus.x).toBeGreaterThan(start.focus.x);
  await userEvent.keyboard("{/KeyD}");
  await drag("MouseRight", { x: 480, y: 360 }, 100, -50);
  await expect.poll(() => camera.getParams().yaw).toBeCloseTo(30, 3);
  return { store, camera, before: store.getState() };
}

/** The tray's centre and corners, in view pixels, once the camera has turned to yaw 0. */
async function lookAtDice(camera: CameraStore) {
  await userEvent.click(panel().getByRole("button", { name: "Look at dice" }));
  await expect.poll(() => camera.getParams().yaw).toBe(0);
  const view = await mountedCamera();
  return {
    centre: pixelOf(view, TRAY_CENTRE),
    corners: TRAY_CORNERS.map((corner) => pixelOf(view, corner)),
  };
}

function expectWithin(points: ScreenPoint[], right: number) {
  for (const point of points) {
    expect(point.x).toBeGreaterThanOrEqual(-EDGE_EPSILON);
    expect(point.x).toBeLessThanOrEqual(right + EDGE_EPSILON);
    expect(point.y).toBeGreaterThanOrEqual(-EDGE_EPSILON);
    expect(point.y).toBeLessThanOrEqual(VIEW_HEIGHT + EDGE_EPSILON);
  }
}

describe("look at dice", () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[dice.look#framed] Look at dice frames the tray beside the Dice panel, applying nothing", async () => {
    const { store, camera, before } = await movedGame();
    await userEvent.click(toolbarButton("Dice"));
    await expect.element(panel()).toBeVisible();

    const { centre, corners } = await lookAtDice(camera);

    expect(camera.getParams().pitch).toBe(20);
    expect(Math.abs(centre.x - 480)).toBeLessThanOrEqual(2);
    expect(Math.abs(centre.y - 376)).toBeLessThanOrEqual(2);
    expectWithin(corners, 960);
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    const across = (Math.max(...xs) - Math.min(...xs)) / 960;
    const down = (Math.max(...ys) - Math.min(...ys)) / VIEW_HEIGHT;
    expect(Math.max(across, down)).toBeGreaterThanOrEqual(0.85);
    expect(window.__wargaming?.commandCount()).toBe(0);
    expect(store.getState()).toBe(before);
  });

  it("[dice.look#both-panels] Look at dice frames the tray beside both panels", async () => {
    const { camera } = await movedGame();
    await userEvent.click(toolbarButton("Dice"));
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(panel()).toBeVisible();
    await expect.element(page.getByRole("complementary", { name: "Tokens" })).toBeVisible();

    const { centre, corners } = await lookAtDice(camera);

    expect(Math.abs(centre.x - 320)).toBeLessThanOrEqual(2);
    expect(Math.abs(centre.y - 376)).toBeLessThanOrEqual(2);
    expectWithin(corners, 640);
  });
});
