import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { type Camera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "../../src/logic/camera.ts";
import { type CameraStore, createCameraStore } from "../../src/renderer/camera-store.ts";
import { getScene, getViewCamera } from "../../src/renderer/scene-access.ts";
import { TableView } from "../../src/renderer/table-view.tsx";
import { App } from "../../src/shell/app.tsx";
import { chooseTheme, resetTheme } from "./theme-helpers.tsx";

type ScreenPoint = { x: number; y: number };

const CORNERS = [
  { x: -914.5, y: -609.5 },
  { x: 914.5, y: -609.5 },
  { x: -914.5, y: 609.5 },
  { x: 914.5, y: 609.5 },
];

function frames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left === 0) {
        resolve();
      } else {
        requestAnimationFrame(() => step(left - 1));
      }
    };
    step(count);
  });
}

function canvasElement(): HTMLCanvasElement {
  const canvas = document.querySelector("canvas");
  if (canvas === null) {
    throw new Error("No canvas mounted");
  }
  return canvas;
}

/** The view's Three camera once the camera edge has framed the table. */
async function mountedCamera(): Promise<Camera> {
  await expect.poll(() => getViewCamera(), { timeout: 5000 }).not.toBeNull();
  const camera = getViewCamera();
  if (camera === null) {
    throw new Error("No camera mounted");
  }
  camera.updateMatrixWorld();
  return camera;
}

/** Normalised device coordinates of a table point (core x, y at height 0). */
function project(camera: Camera, point: { x: number; y: number }): Vector3 {
  camera.updateMatrixWorld();
  return new Vector3(point.x, 0, -point.y).project(camera);
}

/** The view pixel (from the canvas's top-left corner) showing a table point. */
function pixelOf(camera: Camera, point: { x: number; y: number }): ScreenPoint {
  const { width, height } = canvasElement().getBoundingClientRect();
  const ndc = project(camera, point);
  return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
}

/** The table point (core x, y) under a view pixel, or null above the horizon. */
function tablePointAt(camera: Camera, pixel: ScreenPoint): { x: number; y: number } | null {
  const { width, height } = canvasElement().getBoundingClientRect();
  camera.updateMatrixWorld();
  const raycaster = new Raycaster();
  raycaster.setFromCamera(
    new Vector2((pixel.x / width) * 2 - 1, 1 - (pixel.y / height) * 2),
    camera,
  );
  const hit = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
  return hit === null ? null : { x: hit.x, y: -hit.z };
}

/** Dispatches a wheel event at a view pixel; returns whether its default was prevented. */
function wheelAt(pixel: ScreenPoint, init: WheelEventInit): boolean {
  const canvas = canvasElement();
  const rect = canvas.getBoundingClientRect();
  const event = new WheelEvent("wheel", {
    clientX: rect.left + pixel.x,
    clientY: rect.top + pixel.y,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  canvas.dispatchEvent(event);
  return event.defaultPrevented;
}

/** Records every contextmenu event that reaches the window, and whether it was prevented. */
function watchContextMenus() {
  const prevented: boolean[] = [];
  const record = (event: MouseEvent) => prevented.push(event.defaultPrevented);
  window.addEventListener("contextmenu", record);
  return { prevented, stop: () => window.removeEventListener("contextmenu", record) };
}

/** A real mouse drag across the canvas with `button`, starting at a view pixel. */
async function drag(button: "MouseLeft" | "MouseRight", from: ScreenPoint, dx: number, dy = 0) {
  const target = canvasElement();
  await userEvent.pointer([
    { target, coords: from, keys: `[${button}>]` },
    { target, coords: { x: from.x + dx, y: from.y + dy } },
    { keys: `[/${button}]` },
  ]);
}

function expectParamsClose(actual: CameraParams, expected: CameraParams, digits = 3) {
  expect(actual.focus.x).toBeCloseTo(expected.focus.x, digits);
  expect(actual.focus.y).toBeCloseTo(expected.focus.y, digits);
  expect(actual.distance).toBeCloseTo(expected.distance, digits);
  expect(actual.yaw).toBeCloseTo(expected.yaw, digits);
  expect(actual.pitch).toBeCloseTo(expected.pitch, digits);
}

const AWAY: CameraParams = { focus: { x: 300, y: -200 }, distance: 450, yaw: 130, pitch: 60 };

describe("camera framing", () => {
  it("[camera.initial#framed] a 1280 × 720 view frames the whole table from the south at pitch 20", async () => {
    const store = createGameStore(createNewGame());
    const camera = createCameraStore();
    await render(
      <div style={{ width: 1280, height: 720 }}>
        <TableView store={store} camera={camera} />
      </div>,
    );
    const view = await mountedCamera();

    expect(canvasElement().getBoundingClientRect()).toMatchObject({ width: 1280, height: 720 });
    expect(camera.getParams()).toMatchObject({ focus: { x: 0, y: 0 }, yaw: 0, pitch: 20 });
    const corners = CORNERS.map((corner) => project(view, corner));
    for (const corner of corners) {
      expect(Math.abs(corner.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(corner.y)).toBeLessThanOrEqual(1);
      expect(corner.z).toBeLessThan(1);
    }
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    const widthShare = (Math.max(...xs) - Math.min(...xs)) / 2;
    const heightShare = (Math.max(...ys) - Math.min(...ys)) / 2;
    expect(Math.max(widthShare, heightShare)).toBeGreaterThanOrEqual(0.85);
  });
});

describe("camera input", () => {
  let store: GameStore;
  let camera: CameraStore;
  let commands: number;
  let unsubscribe: () => void;

  beforeEach(async () => {
    await resetTheme();
    store = createGameStore(createNewGame());
    camera = createCameraStore();
    commands = 0;
    unsubscribe = store.subscribe(() => {
      commands += 1;
    });
    await render(<App store={store} camera={camera} />);
    await mountedCamera();
  });

  afterEach(() => {
    unsubscribe();
  });

  it("[camera.model#readonly] panning, orbiting, zooming and resetting never touch the game", async () => {
    const before = store.getState();
    const start = camera.getParams();
    const centre = { x: 640, y: 376 };

    await userEvent.keyboard("{KeyW>}");
    await expect.poll(() => camera.getParams().focus.y).toBeGreaterThan(start.focus.y);
    await userEvent.keyboard("{/KeyW}");
    await drag("MouseRight", centre, 100);
    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(30, 3);
    wheelAt(centre, { deltaY: -100 });
    await expect.poll(() => camera.getParams().distance).toBeLessThan(start.distance);
    await userEvent.keyboard("{Home}");
    await expect.poll(() => camera.getParams().yaw).toBe(0);

    expect(commands).toBe(0);
    expect(window.__wargaming?.commandCount()).toBe(0);
    expect(store.getState()).toBe(before);
  });

  it("[camera.reset#button] Reset view returns to the initial overview", async () => {
    const initial = camera.getParams();
    camera.setParams(AWAY);
    await frames(2);
    expect(camera.getParams()).toEqual(AWAY);

    await userEvent.click(page.getByRole("button", { name: "Reset view" }));

    await expect.poll(() => camera.getParams().yaw).toBe(0);
    expectParamsClose(camera.getParams(), initial);
  });

  it("[camera.key-pan#menu-open] keys don't pan while the theme menu is open", async () => {
    await userEvent.click(page.getByRole("button", { name: "Theme" }));
    await expect.element(page.getByRole("menu")).toBeVisible();
    const before = camera.getParams();

    await userEvent.keyboard("{ArrowDown>}");
    await frames(30);
    await userEvent.keyboard("{/ArrowDown}");

    expect(camera.getParams()).toEqual(before);

    // With the menu closed, the same key pans: the wiring above was live. (Down on the
    // focused Theme button would reopen the menu, so focus leaves it first.)
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    await userEvent.keyboard("{ArrowDown>}");
    await expect.poll(() => camera.getParams().focus.y).toBeLessThan(before.focus.y);
    await userEvent.keyboard("{/ArrowDown}");
  });

  it("[camera.orbit#no-menu] right press and release over the view opens no context menu", async () => {
    const menus = watchContextMenus();
    await userEvent.click(page.getByRole("main", { name: "3D view" }), { button: "right" });
    menus.stop();

    expect(menus.prevented.length).toBeGreaterThan(0);
    expect(menus.prevented.every(Boolean)).toBe(true);
  });

  it("[camera.orbit#ctrl-left] Ctrl + left-drag from empty table orbits 30° for 100 px", async () => {
    const view = await mountedCamera();
    const emptyTable = pixelOf(view, { x: -400, y: 0 });
    expect(tablePointAt(view, emptyTable)?.x).toBeCloseTo(-400, 0);
    const before = camera.getParams();
    const menus = watchContextMenus();

    await userEvent.keyboard("{Control>}");
    await drag("MouseLeft", emptyTable, 100);
    await userEvent.keyboard("{/Control}");
    menus.stop();

    await expect.poll(() => camera.getParams().yaw).toBeCloseTo(30, 3);
    expect(camera.getParams()).toMatchObject({ focus: before.focus, distance: before.distance });
    expect(menus.prevented.every(Boolean)).toBe(true);
    expect(store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
  });

  it("[camera.zoom#toward-cursor] the table point under the pointer stays there", async () => {
    const view = await mountedCamera();
    const pointer = pixelOf(view, { x: 400, y: 200 });
    const under = tablePointAt(view, pointer);
    expect(under?.x).toBeCloseTo(400, 0);
    expect(under?.y).toBeCloseTo(200, 0);
    const before = camera.getParams();

    wheelAt(pointer, { deltaY: -100 });
    await expect.poll(() => camera.getParams().distance).toBeLessThan(before.distance);

    const after = tablePointAt(view, pointer);
    expect(Math.abs((after?.x ?? Number.NaN) - 400)).toBeLessThan(1);
    expect(Math.abs((after?.y ?? Number.NaN) - 200)).toBeLessThan(1);
    const { focus } = camera.getParams();
    expect(focus.x).toBeGreaterThan(before.focus.x);
    expect(focus.y).toBeGreaterThan(before.focus.y);
    expect(focus.x / focus.y).toBeCloseTo(2, 1);
  });

  it("[camera.zoom#off-table] above the horizon the zoom is about the focus", async () => {
    camera.setParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 0, pitch: 80 });
    await frames(2);
    const view = await mountedCamera();
    const sky = { x: 640, y: 40 };
    expect(tablePointAt(view, sky)).toBeNull();

    wheelAt(sky, { deltaY: -100 });

    await expect.poll(() => camera.getParams().distance).toBeCloseTo(1000 / 1.15, 3);
    expect(camera.getParams().focus.x).toBeCloseTo(0, 6);
    expect(camera.getParams().focus.y).toBeCloseTo(0, 6);
  });

  it("[camera.wheel-units#horizontal] a horizontal swipe changes nothing and doesn't scroll", async () => {
    const before = camera.getParams();

    await userEvent.wheel(canvasElement(), { delta: { x: 200, y: 0 } });
    const prevented = wheelAt({ x: 640, y: 376 }, { deltaX: 200, deltaY: 0 });
    await frames(5);

    expect(prevented).toBe(true);
    expect(camera.getParams()).toEqual(before);
    expect([window.scrollX, window.scrollY]).toEqual([0, 0]);
    const main = page.getByRole("main", { name: "3D view" }).element();
    expect([main.scrollLeft, main.scrollTop]).toEqual([0, 0]);
  });

  it("[theme.scene#switch] choosing Dark recolours the background and keeps the camera", async () => {
    await expect.poll(() => getScene()?.background).toBeTruthy();
    const background = () => {
      const colour = getScene()?.background;
      return colour && "getHexString" in colour ? colour.getHexString() : null;
    };
    expect(background()).toBe("ffffff");
    camera.setParams(AWAY);
    await frames(2);

    await chooseTheme("dark");

    await expect.poll(background).toBe("0a0a0a");
    expect(camera.getParams()).toEqual(AWAY);
  });
});
