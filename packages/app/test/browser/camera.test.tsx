import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import { createDiceStore } from "#/renderer/dice-store.ts";
import { createDragStore } from "#/renderer/drag-store.ts";
import { MatTexturesProvider } from "#/renderer/mat-texture-context.tsx";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import { createMeasureStore } from "#/renderer/measure-store.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { createShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import { createSnapStore } from "#/renderer/snap-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTokensStore } from "#/renderer/tokens-store.ts";
import { createArmiesStore } from "#/renderer/triumph/armies-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { createUnitsStore } from "#/renderer/units-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { loadFakeTexture } from "./mat-texture-helpers.ts";
import { chooseTheme, resetTheme } from "./theme-helpers.tsx";
import { openToolbarMenu } from "./toolbar.ts";
import {
  canvasElement,
  drag,
  frames,
  mountedCamera,
  pixelOf,
  project,
  tablePointAt,
  watchContextMenus,
  wheelAt,
} from "./view-helpers.ts";

const CORNERS = [
  { x: -914.5, y: -609.5 },
  { x: 914.5, y: -609.5 },
  { x: -914.5, y: 609.5 },
  { x: 914.5, y: 609.5 },
];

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
    const store = createAppStore(createNewGame());
    const camera = createCameraStore();
    await render(
      <div style={{ width: 1280, height: 720 }}>
        <MatTexturesProvider matTextures={createMatTextures(loadFakeTexture)}>
          <TableView
            store={store}
            camera={camera}
            selection={createSelectionStore()}
            measure={createMeasureStore(store.getState)}
            terrain={createTerrainStore()}
            drag={createDragStore()}
            dice={createDiceStore()}
            tokens={createTokensStore()}
            armies={createArmiesStore()}
            units={createUnitsStore(store)}
            snap={createSnapStore()}
            showDeployment={createShowDeploymentStore()}
            terrainCard={createTerrainCardStore()}
          />
        </MatTexturesProvider>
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

describe("camera model", () => {
  it("[camera.model#top-down] a top-down view turned to yaw 90 has east up and north left", async () => {
    const store = createAppStore(createNewGame());
    const camera = createCameraStore();
    await render(
      <div style={{ width: 1280, height: 720 }}>
        <MatTexturesProvider matTextures={createMatTextures(loadFakeTexture)}>
          <TableView
            store={store}
            camera={camera}
            selection={createSelectionStore()}
            measure={createMeasureStore(store.getState)}
            terrain={createTerrainStore()}
            drag={createDragStore()}
            dice={createDiceStore()}
            tokens={createTokensStore()}
            armies={createArmiesStore()}
            units={createUnitsStore(store)}
            snap={createSnapStore()}
            showDeployment={createShowDeploymentStore()}
            terrainCard={createTerrainCardStore()}
          />
        </MatTexturesProvider>
      </div>,
    );
    await mountedCamera();
    camera.setParams({ focus: { x: 0, y: 0 }, distance: 1000, yaw: 90, pitch: 0 });
    await frames(2);
    const view = await mountedCamera();

    const east = pixelOf(view, { x: 100, y: 0 });
    const north = pixelOf(view, { x: 0, y: 100 });
    expect(Math.abs(east.x - 640)).toBeLessThanOrEqual(1);
    expect(east.y).toBeLessThan(360);
    expect(Math.abs(north.y - 360)).toBeLessThanOrEqual(1);
    expect(north.x).toBeLessThan(640);
  });
});

describe("camera input", () => {
  let store: AppStore;
  let camera: CameraStore;
  let commands: number;
  let unsubscribe: () => void;

  beforeEach(async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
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

  it("[camera.key-pan#menu-open] keys don't pan while the Theme submenu is open", async () => {
    await openToolbarMenu(page, "Game", "Theme");
    const before = camera.getParams();

    await userEvent.keyboard("{ArrowDown>}");
    await frames(30);
    await userEvent.keyboard("{/ArrowDown}");

    expect(camera.getParams()).toEqual(before);

    // With the menu closed, the same key pans: the wiring above was live. (Down on the
    // focused Game button would reopen the menu, so focus leaves it first.)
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
