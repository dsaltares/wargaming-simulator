import { clampStandPosition } from "@wargaming/core/model/clamp.ts";
import type { Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Camera } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { commands, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  drag,
  frames,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
  tablePointAt,
} from "./view-helpers.ts";

declare module "vitest/browser" {
  interface BrowserCommands {
    releaseOutsideWindow: () => Promise<void>;
  }
}

type TablePoint = { x: number; y: number };

const TOLERANCE_MM = 2;

describe("dragging a stand", () => {
  let store: AppStore;
  let camera: CameraStore;
  let view: Camera;
  let applied: number;
  let unsubscribe: () => void;

  beforeEach(async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
    camera = createCameraStore();
    applied = 0;
    unsubscribe = store.subscribe(() => {
      applied += 1;
    });
    await render(<App store={store} camera={camera} />);
    view = await mountedCamera();
    await expect.poll(() => getScene()?.getObjectByName(`stand:${stand().id}`)).toBeTruthy();
  });

  afterEach(async () => {
    unsubscribe();
    // Leaves no button held for the next test.
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  function stand(): Stand {
    const [first] = store.getState().stands;
    if (first === undefined) {
      throw new Error("No stand in the game");
    }
    return first;
  }

  /** Where the stand is drawn: its `stand:<id>` object, as a table point. */
  function drawn(): TablePoint {
    const object = getScene()?.getObjectByName(`stand:${stand().id}`);
    if (object === undefined) {
      throw new Error("No stand object in the scene");
    }
    return { x: object.position.x, y: -object.position.z };
  }

  function expectNear(actual: TablePoint, expected: TablePoint) {
    expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(TOLERANCE_MM);
    expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(TOLERANCE_MM);
  }

  /** The view pixel over a table point. */
  function over(point: TablePoint): ScreenPoint {
    return pixelOf(view, point);
  }

  /** Presses the left button over the stand's centre and moves to the pixel over `point`. */
  async function grabAndMoveTo(point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over(point) },
    ]);
  }

  function cursor(): string {
    return getComputedStyle(canvasElement()).cursor;
  }

  it("[drag.move#centre] dragging from the centre to (300, 0) applies one units.move", async () => {
    await grabAndMoveTo({ x: 300, y: 0 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(applied).toBe(1);
    expect(window.__wargaming?.commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("units.move");
    expectNear(stand().position, { x: 300, y: 0 });
    await expect.poll(drawn).toEqual(stand().position);
  });

  it("[drag.move#preview] the stand is drawn under the pointer before release", async () => {
    await grabAndMoveTo({ x: 150, y: 50 });

    await expect.poll(() => Math.abs(drawn().x - 150)).toBeLessThanOrEqual(TOLERANCE_MM);
    expectNear(drawn(), { x: 150, y: 50 });
    expect(stand().position).toEqual({ x: 0, y: 0 });
    expect(applied).toBe(0);
  });

  it("[drag.move#release-outside] releasing outside the window applies the drawn position", async () => {
    await grabAndMoveTo({ x: 150, y: 50 });
    await expect.poll(() => Math.abs(drawn().x - 150)).toBeLessThanOrEqual(TOLERANCE_MM);
    expectNear(drawn(), { x: 150, y: 50 });

    await commands.releaseOutsideWindow();

    await expect.poll(() => applied).toBe(1);
    expectNear(stand().position, { x: 150, y: 50 });
    expect(window.__wargaming?.lastCommandType()).toBe("units.move");
  });

  it("[drag.cursor#states] the cursor goes default, grab, grabbing, default", async () => {
    const target = canvasElement();
    const seen: string[] = [];

    await userEvent.pointer({ target, coords: over({ x: -400, y: 200 }) });
    seen.push(cursor());
    await userEvent.pointer({ target, coords: over({ x: 0, y: 0 }) });
    seen.push(cursor());
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 100, y: 0 }) },
    ]);
    seen.push(cursor());
    // Past the east edge the stand stops at the edge, so the pointer is off every stand.
    await userEvent.pointer({ target, coords: over({ x: 960, y: 0 }) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    seen.push(cursor());

    expect(seen).toEqual(["default", "grab", "grabbing", "default"]);
    expect(applied).toBe(1);
  });

  it("[drag.empty-table#noop] a left-drag on empty table moves nothing: no command, no camera change", async () => {
    const start = over({ x: -500, y: 300 });
    expect(tablePointAt(view, start)?.x).toBeCloseTo(-500, 0);
    const before = camera.getParams();

    await drag("MouseLeft", start, 200);
    await frames(5);

    expect(applied).toBe(0);
    expect(camera.getParams()).toEqual(before);
    expect(stand().position).toEqual({ x: 0, y: 0 });
  });

  it("[camera.orbit#on-stand] a right-drag starting on the stand orbits 30° and moves nothing", async () => {
    const before = camera.getParams();

    await drag("MouseRight", over({ x: 0, y: 0 }), 100);

    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(before.yaw + 30, 3);
    expect(applied).toBe(0);
    expect(stand().position).toEqual({ x: 0, y: 0 });
  });

  it("[camera.orbit#ctrl-left-on-stand] Ctrl + left-drag on the stand orbits and moves nothing", async () => {
    const before = camera.getParams();

    await userEvent.keyboard("{Control>}");
    await drag("MouseLeft", over({ x: 0, y: 0 }), 100);
    await userEvent.keyboard("{/Control}");

    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(before.yaw + 30, 3);
    expect(applied).toBe(0);
    expect(stand().position).toEqual({ x: 0, y: 0 });
    expectNear(drawn(), { x: 0, y: 0 });
  });

  function rightEdge(): { x: number; y: number } {
    const { width, height } = canvasElement().getBoundingClientRect();
    return { x: width - 10, y: height / 2 };
  }

  it("[camera.edge-pan#right] a pointer resting at the right edge, no button held, leaves the focus", async () => {
    camera.setParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    await frames(2);

    await userEvent.pointer({ target: canvasElement(), coords: rightEdge() });
    await new Promise((resolve) => setTimeout(resolve, 500));
    await frames(2);

    expect(camera.getParams().focus).toEqual({ x: 0, y: 0 });
  });

  it("[camera.edge-pan#while-dragging] after the release at the edge, the focus stops", async () => {
    camera.setParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    await frames(2);
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: rightEdge() },
    ]);
    await expect.poll(() => camera.getParams().focus.x, { timeout: 5000 }).toBeGreaterThan(100);

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(2);
    const released = camera.getParams().focus;
    await frames(10);

    expect(camera.getParams().focus).toEqual(released);
  });

  it("[camera.edge-pan#while-dragging] the view pans east and the stand stays under the pointer", async () => {
    camera.setParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 20 });
    await frames(2);
    const edge = rightEdge();

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: edge },
    ]);
    await expect.poll(() => camera.getParams().focus.x, { timeout: 5000 }).toBeGreaterThan(100);

    // Read in one go, between frames: the camera and the drag both stepped in the last one.
    const under = tablePointAt(view, edge);
    expect(under).not.toBeNull();
    const expected = clampStandPosition(store.getState().table, stand(), under ?? { x: 0, y: 0 });
    expectNear(drawn(), expected);
    expect(stand().position).toEqual({ x: 0, y: 0 });

    await userEvent.keyboard("{Escape}");
    expectNear(drawn(), { x: 0, y: 0 });
  });
});
