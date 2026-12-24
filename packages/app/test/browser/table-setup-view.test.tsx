import { createNewGame } from "@wargaming/core/new-game.ts";
import { Box3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { chooseToolbarItem } from "./toolbar.ts";
import { canvasElement, frames, mountedCamera, project } from "./view-helpers.ts";

const SMALL_CORNERS = [
  { x: -305, y: -305 },
  { x: 305, y: -305 },
  { x: -305, y: 305 },
  { x: 305, y: 305 },
];

const dialog = () => page.getByRole("dialog", { name: "Table setup" });

/** A new game whose 3D view, under the 48 px toolbar, is 1280 × 720 px. */
async function show(): Promise<{ store: AppStore; camera: CameraStore }> {
  await page.viewport(1280, 768);
  await resetTheme();
  const store = createAppStore(createNewGame());
  const camera = createCameraStore();
  await render(<App store={store} camera={camera} />);
  await mountedCamera();
  await expect.poll(() => canvasElement().getBoundingClientRect().height).toBe(720);
  return { store, camera };
}

function trayCentre(): { x: number; y: number } | null {
  const tray = getScene()?.getObjectByName("dice-tray");
  if (tray === undefined) {
    return null;
  }
  tray.updateWorldMatrix(true, true);
  const box = new Box3().setFromObject(tray);
  return { x: (box.min.x + box.max.x) / 2, y: -(box.min.z + box.max.z) / 2 };
}

describe("the view follows the table's size", () => {
  afterEach(async () => {
    await page.viewport(1280, 800);
  });

  it("[setup.view#apply] applying 2 × 2 ft frames the 610 × 610 table and moves the tray to (−435, 0)", async () => {
    const { store, camera } = await show();
    expect(canvasElement().getBoundingClientRect().width).toBe(1280);
    camera.setParams({ ...camera.getParams(), focus: { x: 500, y: 200 } });
    await frames(2);

    await chooseToolbarItem(page, "Game", "Table", "Setup…");
    await userEvent.click(dialog().getByLabelText("Size", { exact: true }));
    await userEvent.click(page.getByRole("option", { name: "2 × 2 ft", exact: true }));
    await userEvent.click(dialog().getByRole("button", { name: "Apply", exact: true }));
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(store.getState().table).toMatchObject({ width: 610, depth: 610 });
    await expect.poll(() => camera.getParams().focus).toEqual({ x: 0, y: 0 });
    expect(camera.getParams()).toMatchObject({ yaw: 0, pitch: 20 });
    await frames(2);
    const view = await mountedCamera();
    for (const corner of SMALL_CORNERS.map((each) => project(view, each))) {
      expect(Math.abs(corner.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(corner.y)).toBeLessThanOrEqual(1);
      expect(corner.z).toBeLessThan(1);
    }
    await expect.poll(() => trayCentre()?.x).toBeCloseTo(-435, 3);
    expect(trayCentre()?.y).toBeCloseTo(0, 3);
  });

  it("[setup.view#undo] redoing a resize to 610 × 610 clamps a focus at (900, 0) to (305, 0)", async () => {
    const { store, camera } = await show();
    const result = store.dispatch({ type: "table.setup", args: { width: 610, depth: 610 } });
    expect(result.ok).toBe(true);
    expect(store.undo()).toBe(true);
    expect(store.getState().table).toMatchObject({ width: 1829, depth: 1219 });
    camera.setParams({ ...camera.getParams(), focus: { x: 900, y: 0 } });
    await frames(2);
    expect(camera.getParams().focus).toEqual({ x: 900, y: 0 });

    expect(store.redo()).toBe(true);

    await expect.poll(() => camera.getParams().focus).toEqual({ x: 305, y: 0 });
    await frames(2);
    expect(camera.getParams().focus).toEqual({ x: 305, y: 0 });
  });
});
