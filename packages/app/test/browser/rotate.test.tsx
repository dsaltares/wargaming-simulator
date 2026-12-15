import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { type Camera, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "../../src/renderer/scene-access.ts";
import { App } from "../../src/shell/app.tsx";
import { type AppStore, createAppStore } from "../../src/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf, type ScreenPoint } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };
const TABLE = { width: 1829, depth: 1219 };

function rectStand(id: string, x: number, y = 0): Stand {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y }, facing: 0 };
}

function selection(): readonly string[] {
  return window.__wargaming?.getSelection() ?? [];
}

function commandCount(): number {
  return window.__wargaming?.commandCount() ?? -1;
}

function handle(): Object3D | undefined {
  return getScene()?.getObjectByName("rotate-handle");
}

function handleShown(): boolean {
  return handle()?.visible === true;
}

/** The handle's centre on the table, or null while it is hidden. */
function handleCentre(): TablePoint | null {
  const object = handle();
  if (object?.visible !== true) {
    return null;
  }
  const at = object.getWorldPosition(new Vector3());
  return { x: at.x, y: -at.z };
}

/** The facing the stand is drawn at, in tenths of a degree (0 to 3599). */
function drawnFacing(id: string): number {
  const rotationY = getScene()?.getObjectByName(`stand:${id}`)?.rotation.y ?? Number.NaN;
  return (Math.round((-rotationY * 1800) / Math.PI) + 3600) % 3600;
}

/** Where the new game's stand puts its handle at `facing`: 27.5 mm out along it. */
function handleCentreAt(facing: number): TablePoint {
  const angle = (facing / 1800) * Math.PI;
  return { x: 27.5 * Math.sin(angle), y: 27.5 * Math.cos(angle) };
}

function cursor(): string {
  return getComputedStyle(canvasElement()).cursor;
}

describe("the rotate handle", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  async function showNewGame(): Promise<string> {
    await show(createNewGame());
    return store.getState().stands[0]?.id ?? "";
  }

  function stand(id: string): Stand {
    const found = store.getState().stands.find((candidate) => candidate.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found;
  }

  function over(point: TablePoint): ScreenPoint {
    return pixelOf(view, point);
  }

  /** The view pixel over the handle's sphere. */
  function overHandle(): ScreenPoint {
    const object = handle();
    if (object === undefined) {
      throw new Error("No rotate handle in the scene");
    }
    const ndc = object.getWorldPosition(new Vector3()).project(view);
    const { width, height } = canvasElement().getBoundingClientRect();
    return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
  }

  async function clickAt(point: TablePoint, shift = false) {
    if (shift) {
      await userEvent.keyboard("{Shift>}");
    }
    await userEvent.pointer({ target: canvasElement(), coords: over(point), keys: "[MouseLeft]" });
    if (shift) {
      await userEvent.keyboard("{/Shift}");
    }
  }

  async function select(id: string) {
    await clickAt(stand(id).position);
    await expect.poll(handleShown).toBe(true);
  }

  /** Presses the left button over the handle and moves to the pixel over `point`. */
  async function turnTowards(point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: overHandle(), keys: "[MouseLeft>]" },
      { target, coords: over(point) },
    ]);
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  /** How far the handle's centre is from `expected`, in mm; infinite while it is hidden. */
  function handleOffFrom(expected: TablePoint): number {
    const centre = handleCentre();
    return centre === null
      ? Number.POSITIVE_INFINITY
      : Math.hypot(centre.x - expected.x, centre.y - expected.y);
  }

  it("[rotate.handle#north] a selected stand facing north has its handle at (0, 27.5)", async () => {
    const id = await showNewGame();

    await select(id);

    expect(handleOffFrom({ x: 0, y: 27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#turned] a turned oval has its handle at (145, 0)", async () => {
    await show({
      table: TABLE,
      stands: [
        {
          id: A,
          base: { shape: "oval", width: 35, depth: 60 },
          position: { x: 100, y: 0 },
          facing: 900,
        },
      ],
    });

    await select(A);

    expect(handleOffFrom({ x: 145, y: 0 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#hidden] no handle with nothing or two stands selected", async () => {
    await show({ table: TABLE, stands: [rectStand(A, 0), rectStand(B, -200)] });
    await frames(2);
    expect(handleShown()).toBe(false);

    await clickAt(stand(A).position);
    await clickAt(stand(B).position, true);
    await frames(2);

    expect(selection()).toEqual([A, B]);
    expect(handleShown()).toBe(false);
  });

  it("[rotate.handle#hidden] no handle while the stand is dragged", async () => {
    const id = await showNewGame();
    await select(id);
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: over({ x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 150, y: 0 }) },
    ]);
    await frames(2);
    expect(handleShown()).toBe(false);

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await expect.poll(handleShown).toBe(true);
    expect(handleOffFrom({ x: stand(id).position.x, y: 27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.drag#east] dragging the handle to (100, 0) applies one stand.rotate to 900", async () => {
    const id = await showNewGame();
    await select(id);

    await turnTowards({ x: 100, y: 0 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("stand.rotate");
    expect(stand(id).facing).toBe(900);
    await expect.poll(() => drawnFacing(id)).toBe(900);
    expect(selection()).toEqual([id]);
  });

  it("[rotate.drag#precision] the stand is drawn at 733, then 750 with Shift", async () => {
    const id = await showNewGame();
    await select(id);

    await turnTowards({ x: 100, y: 30 });
    await expect.poll(() => drawnFacing(id)).toBe(733);
    await userEvent.keyboard("{Shift>}");
    await expect.poll(() => drawnFacing(id)).toBe(750);

    expect(stand(id).facing).toBe(0);
    expect(commandCount()).toBe(0);
  });

  it("[rotate.drag#escape] Escape restores the facing and keeps the selection", async () => {
    const id = await showNewGame();
    await select(id);
    await turnTowards({ x: 100, y: 0 });
    await expect.poll(() => drawnFacing(id)).toBe(900);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(drawnFacing(id)).toBe(0);
    expect(stand(id).facing).toBe(0);
    expect(commandCount()).toBe(0);
    expect(selection()).toEqual([id]);
  });

  it("[rotate.drag#cursor] the cursor goes grab, grabbing, default", async () => {
    const id = await showNewGame();
    await select(id);
    const target = canvasElement();
    const seen: string[] = [];

    await userEvent.pointer({ target, coords: overHandle() });
    seen.push(cursor());
    await userEvent.pointer([
      { target, coords: overHandle(), keys: "[MouseLeft>]" },
      { target, coords: over({ x: 100, y: 0 }) },
    ]);
    seen.push(cursor());
    await userEvent.pointer({ target, coords: over(EMPTY_TABLE) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    seen.push(cursor());

    expect(seen).toEqual(["grab", "grabbing", "default"]);
  });

  it("the handle follows a turn with E", async () => {
    const id = await showNewGame();
    await select(id);

    await userEvent.keyboard("e");

    expect(stand(id).facing).toBe(150);
    await expect.poll(() => handleOffFrom(handleCentreAt(150))).toBeLessThanOrEqual(0.5);
  });

  it("E does nothing while the handle is dragged", async () => {
    const id = await showNewGame();
    await select(id);
    await turnTowards({ x: 100, y: 0 });
    await expect.poll(() => drawnFacing(id)).toBe(900);

    await userEvent.keyboard("e");

    expect(commandCount()).toBe(0);
    expect(drawnFacing(id)).toBe(900);
  });

  it("[rotate.drag#edge] a turn toward (912, 10) stops at 23 by the table edge", async () => {
    await show({ table: TABLE, stands: [rectStand(A, 902)] });
    await select(A);

    await turnTowards({ x: 912, y: 10 });
    await expect.poll(() => drawnFacing(A)).toBe(23);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(stand(A).facing).toBe(23);
    expect(commandCount()).toBe(1);
  });
});
