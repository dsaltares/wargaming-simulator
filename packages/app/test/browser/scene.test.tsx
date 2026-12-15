import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { Box3, type Object3D, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "../../src/renderer/scene-access.ts";
import { App } from "../../src/shell/app.tsx";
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

function expectClose(actual: number[], expected: number[]) {
  expect(actual).toHaveLength(expected.length);
  for (const [i, value] of expected.entries()) {
    expect(actual[i]).toBeCloseTo(value, 3);
  }
}

describe("3D scene", () => {
  let store: GameStore;
  let standId: string;

  beforeEach(async () => {
    await resetTheme();
    store = createGameStore(createNewGame());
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

  it("installs the read-only test bridge on window", () => {
    expect(window.__wargaming?.getState()).toBe(store.getState());
    expect(window.__wargaming?.commandCount()).toBe(0);
    store.dispatch({ type: "stand.move", args: { standId, to: { x: 10, y: 0 } } });
    expect(window.__wargaming?.commandCount()).toBe(1);
    expect(window.__wargaming?.getState().stands[0]?.position).toEqual({ x: 10, y: 0 });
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
