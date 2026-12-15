import { createNewGame } from "@wargaming/core/new-game.ts";
import { Box3, type Object3D, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "../../src/renderer/scene-access.ts";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { emulateOs, htmlIsDark, resetTheme } from "./theme-helpers.tsx";

/** Core coordinates of a Three box: x east, y north (Three -z), h up (Three y). */
function extent(box: Box3) {
  return {
    x: [box.min.x, box.max.x],
    y: [-box.max.z, -box.min.z],
    h: [box.min.y, box.max.y],
  };
}

function boxOf(object: Object3D): Box3 {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
}

/** The named object once the scene has mounted it. */
async function sceneObject(name: string): Promise<Object3D> {
  await expect.poll(() => getScene()?.getObjectByName(name), { timeout: 5000 }).toBeDefined();
  const object = getScene()?.getObjectByName(name);
  if (object === undefined) {
    throw new Error(`No object named ${name}`);
  }
  return object;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function expectWithin(actual: number[], expected: number[], tolerance: number) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, value] of expected.entries()) {
    expect(Math.abs((actual[i] ?? Number.NaN) - value)).toBeLessThanOrEqual(tolerance);
  }
}

function expectClose(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, value] of expected.entries()) {
    expect(actual[i]).toBeCloseTo(value, 3);
  }
}

describe("3D scene", () => {
  let store: AppStore;
  let standId: string;

  beforeEach(async () => {
    await resetTheme();
    store = createAppStore(createNewGame());
    standId = store.getState().stands[0]?.id ?? "";
    await render(<App store={store} />);
  });

  it("[table.render#table] the table's top face spans the 6 × 4 ft table at height 0", async () => {
    const table = await sceneObject("table");
    const box = extent(boxOf(table));

    expectClose(box.x, [-914.5, 914.5]);
    expectClose(box.y, [-609.5, 609.5]);
    expect(box.h[1]).toBeCloseTo(0, 6);
  });

  it("[table.render#stand] one 25 × 25 × 3 mm stand at the centre, on the table, front to the north", async () => {
    const stand = await sceneObject(`stand:${standId}`);
    const box = extent(boxOf(stand));

    expect(getScene()?.children.filter((o) => o.name.startsWith("stand:"))).toHaveLength(1);
    expectClose(box.x, [-12.5, 12.5]);
    expectClose(box.y, [-12.5, 12.5]);
    expectClose(box.h, [0, 3]);

    const front = extent(boxOf(await sceneObject(`stand-front:${standId}`)));
    expectClose(front.x, [-12.5, 12.5]);
    expect(front.y[1]).toBeCloseTo(12.5, 3);
    expect(front.y[0]).toBeGreaterThan(0);
  });

  it("[table.render#follows-state] a stand.move to (300, -200) is drawn by the next frame", async () => {
    const stand = await sceneObject(`stand:${standId}`);

    const result = store.dispatch({
      type: "stand.move",
      args: { standId, to: { x: 300, y: -200 } },
    });
    expect(result.ok).toBe(true);
    await nextFrame();

    const centre = boxOf(stand).getCenter(new Vector3());
    expectClose([centre.x, -centre.z, centre.y], [300, -200, 1.5]);
  });

  it("[table.render#follows-rotation] a stand.rotate to 900 draws the front marker on the east edge", async () => {
    await sceneObject(`stand:${standId}`);

    const result = store.dispatch({ type: "stand.rotate", args: { standId, facing: 900 } });
    expect(result.ok).toBe(true);
    await nextFrame();

    const front = extent(boxOf(await sceneObject(`stand-front:${standId}`)));
    expect(front.x[1]).toBeCloseTo(12.5, 3);
    expect(front.x[0]).toBeGreaterThan(0);
    expectClose(front.y, [-12.5, 12.5]);
  });

  it("[table.render#shapes] round, oval and turned bases span their footprints, fronts north and east", async () => {
    const ids = {
      round: "round-stand-000000000",
      oval: "oval-stand-0000000000",
      rect: "rect-stand-0000000000",
    };
    window.__wargaming?.setGame({
      table: { width: 1829, depth: 1219 },
      stands: [
        {
          id: ids.round,
          base: { shape: "round", diameter: 32 },
          position: { x: 100, y: 0 },
          facing: 0,
        },
        {
          id: ids.oval,
          base: { shape: "oval", width: 35, depth: 60 },
          position: { x: -200, y: 0 },
          facing: 900,
        },
        {
          id: ids.rect,
          base: { shape: "rect", width: 40, depth: 20 },
          position: { x: 0, y: 300 },
          facing: 900,
        },
      ],
    });
    await nextFrame();

    const expected = {
      round: { x: [84, 116], y: [-16, 16] },
      oval: { x: [-230, -170], y: [-17.5, 17.5] },
      rect: { x: [-10, 10], y: [280, 320] },
    };
    for (const [shape, plan] of Object.entries(expected)) {
      const id = ids[shape as keyof typeof ids];
      const box = extent(boxOf(await sceneObject(`stand:${id}`)));
      expectWithin(box.x, plan.x, 0.1);
      expectWithin(box.y, plan.y, 0.1);
      expectWithin(box.h, [0, 3], 0.1);
    }
    expect(getScene()?.getObjectByName(`stand:${standId}`)).toBeUndefined();

    const front = async (id: string) =>
      boxOf(await sceneObject(`stand-front:${id}`)).getCenter(new Vector3());
    const round = await front(ids.round);
    expect(-round.z).toBeGreaterThan(0);
    expect(round.x).toBeCloseTo(100, 3);
    const oval = await front(ids.oval);
    expect(oval.x).toBeGreaterThan(-200);
    expect(-oval.z).toBeCloseTo(0, 3);
    const rect = await front(ids.rect);
    expect(rect.x).toBeGreaterThan(0);
    expect(-rect.z).toBeCloseTo(300, 3);
  });

  it("installs the test bridge on window, counting commands and recording the last one's type", () => {
    expect(window.__wargaming?.getState()).toBe(store.getState());
    expect(window.__wargaming?.commandCount()).toBe(0);
    expect(window.__wargaming?.lastCommandType()).toBeNull();
    store.dispatch({ type: "stand.move", args: { standId, to: { x: 10, y: 0 } } });
    expect(window.__wargaming?.commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("stand.move");
    expect(window.__wargaming?.getState().stands[0]?.position).toEqual({ x: 10, y: 0 });
    store.dispatch({ type: "stands.remove", args: { standIds: [standId] } });
    expect(window.__wargaming?.lastCommandType()).toBe("stands.remove");
  });

  it("setGame replaces the game state without counting a command", () => {
    const game = { table: { width: 1000, depth: 800 }, stands: [] };
    window.__wargaming?.setGame(game);
    expect(window.__wargaming?.getState()).toBe(game);
    expect(store.getState()).toBe(game);
    expect(window.__wargaming?.commandCount()).toBe(0);
  });
});

describe("without WebGL 2", () => {
  beforeEach(async () => {
    await resetTheme();
    const original = HTMLCanvasElement.prototype.getContext;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
      this: HTMLCanvasElement,
      ...args: Parameters<HTMLCanvasElement["getContext"]>
    ) {
      return args[0] === "webgl2" ? null : original.apply(this, args);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("[table.webgl-missing#message] shows only the message, in the current theme, with no canvas or toolbar", async () => {
    await emulateOs("dark");
    await render(<App />);

    await expect
      .element(
        page.getByText("This app needs WebGL 2, which your browser or device doesn't provide."),
      )
      .toBeVisible();
    expect(htmlIsDark()).toBe(true);
    expect(document.querySelector("canvas")).toBeNull();
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
    for (const name of ["Add stand", "Delete", "Reset view", "Theme"]) {
      expect(page.getByRole("button", { name }).elements()).toHaveLength(0);
    }
  });
});
