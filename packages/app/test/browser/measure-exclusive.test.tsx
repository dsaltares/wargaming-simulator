import type { Camera } from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import type { CameraParams } from "#/logic/camera.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { renderApp, resetTheme } from "./theme-helpers.tsx";
import { toolbarItemEnabled } from "./toolbar.ts";
import {
  canvasElement,
  drag,
  frames,
  mountedCamera,
  pixelOf,
  selectedStands,
} from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("the test bridge is not installed");
  }
  return found;
}

function standId(): string {
  return bridge().getState().stands[0]?.id ?? "";
}

function standPosition(): TablePoint | undefined {
  return bridge().getState().stands[0]?.position;
}

function handleShown(): boolean {
  return getScene()?.getObjectByName("rotate-handle")?.visible === true;
}

function deleteEnabled(): Promise<boolean> {
  return toolbarItemEnabled(page, "Edit", "Delete");
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

describe("measure mode pauses the stand tools", () => {
  let view: Camera;

  function over(point: TablePoint) {
    return pixelOf(view, point);
  }

  async function clickStand() {
    await userEvent.pointer({
      target: canvasElement(),
      coords: over({ x: 0, y: 0 }),
      keys: "[MouseLeft]",
    });
    expect(selectedStands()).toEqual([standId()]);
  }

  beforeEach(async () => {
    await resetTheme();
    await renderApp();
    view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${standId()}`)).toBeTruthy();
  });

  it("[measure.exclusive#paused] with the Ruler on, no handle, Delete disabled, E/Delete/Backspace apply nothing", async () => {
    await clickStand();
    await expect.poll(handleShown).toBe(true);
    expect(await deleteEnabled()).toBe(true);

    await userEvent.keyboard("{KeyM}");
    await userEvent.keyboard("{KeyE}");
    await userEvent.keyboard("{Delete}");
    await userEvent.keyboard("{Backspace}");

    await expect.poll(handleShown).toBe(false);
    expect(await deleteEnabled()).toBe(false);
    expect(bridge().commandCount()).toBe(0);
    expect(bridge().getState().stands).toHaveLength(1);
    expect(bridge().getState().stands[0]?.facing).toBe(0);
    expect(selectedStands()).toEqual([standId()]);

    await userEvent.keyboard("{KeyM}");

    await expect.poll(handleShown).toBe(true);
    expect(await deleteEnabled()).toBe(true);
  });

  it("[measure.exclusive] with the Ruler on, clicking and left-dragging the stand select and move nothing", async () => {
    await userEvent.keyboard("{KeyM}");
    const target = canvasElement();

    await userEvent.pointer({ target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft]" });
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 300, y: 0 }) },
      { keys: "[/MouseLeft]" },
    ]);
    await frames(5);

    expect(selectedStands()).toEqual([]);
    expect(bridge().commandCount()).toBe(0);
    expect(standPosition()).toEqual({ x: 0, y: 0 });
  });

  it("[measure.exclusive#camera] with the Ruler on, a right-drag orbits 30° and W pans toward the yaw", async () => {
    const start: CameraParams = { focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 };
    bridge().setCamera(start);
    await frames(2);
    view = await mountedCamera();
    await userEvent.keyboard("{KeyM}");
    const { width, height } = canvasElement().getBoundingClientRect();

    await drag("MouseRight", { x: width / 2, y: height / 2 }, 100);
    await expect.poll(() => bridge().getCamera().yaw).toBeCloseTo(30, 3);
    const orbited = bridge().getCamera();
    await userEvent.keyboard("{KeyW>}");
    await expect
      .poll(
        () => {
          const { x, y } = bridge().getCamera().focus;
          return Math.hypot(x - orbited.focus.x, y - orbited.focus.y);
        },
        { timeout: 5000 },
      )
      .toBeGreaterThan(100);
    await userEvent.keyboard("{/KeyW}");

    const { focus } = bridge().getCamera();
    const dx = focus.x - orbited.focus.x;
    const dy = focus.y - orbited.focus.y;
    const length = Math.hypot(dx, dy);
    expect(length).toBeGreaterThan(0);
    // Forward at yaw 30° is (sin 30°, cos 30°); within 10°, so not the 0° heading before the orbit.
    const forward = { x: 0.5, y: Math.sqrt(3) / 2 };
    expect((dx * forward.x + dy * forward.y) / length).toBeGreaterThan(Math.cos(Math.PI / 18));
    expect(bridge().getMeasurement()?.tool).toBe("ruler");
  });

  it("[measure.exclusive#cursor] R, empty table, stand, R: crosshair, crosshair, grab", async () => {
    const target = canvasElement();
    const seen: string[] = [];

    await userEvent.keyboard("{KeyR}");
    await userEvent.pointer({ target, coords: over({ x: -400, y: 200 }) });
    seen.push(cursor());
    await userEvent.pointer({ target, coords: over({ x: 0, y: 0 }) });
    seen.push(cursor());
    await userEvent.keyboard("{KeyR}");
    seen.push(cursor());

    expect(seen).toEqual(["crosshair", "crosshair", "grab"]);
  });
});
