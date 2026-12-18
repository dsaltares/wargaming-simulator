import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { type Camera, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  type ScreenPoint,
  selectedStands,
} from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const EMPTY_TABLE: TablePoint = { x: -500, y: 300 };
const S5 = REGIMENT_STAND_IDS[4] ?? "";
const ROUND_25 = { shape: "round", diameter: 25 } as const;
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;

/** A skirmish unit of round 25 mm stands `A` at (0, 0) and `B` at (`bx`, 0), both facing 0. */
function skirmishPair(bx: number): GameState {
  const unit = unitOf("skirmish-0000000000000", [A, B]);
  return tableWithUnits({ unit, stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, bx)] });
}

/** The rank of `state.rotate-unit#regiment`: 3 files of 25 × 25 mm stands, `A` at (0, 0). */
function rank(): GameState {
  const unit = unitOf("rank-00000000000000000", [A, B, C], { type: "close-order", files: 3 });
  const members = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25), standAt(C, SQUARE_25, 50)];
  return tableWithUnits({ unit, stands: members });
}

function rectStand(id: string, x: number, y = 0): Stand {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y }, facing: 0 };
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

/** Where the new game's stand puts its handle at `facing`: 27.5 mm behind it. */
function handleCentreAt(facing: number): TablePoint {
  const angle = (facing / 1800) * Math.PI;
  return { x: -27.5 * Math.sin(angle), y: -27.5 * Math.cos(angle) };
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

  async function clickAt(point: TablePoint, modifier?: "Shift" | "Alt") {
    if (modifier !== undefined) {
      await userEvent.keyboard(`{${modifier}>}`);
    }
    await userEvent.pointer({ target: canvasElement(), coords: over(point), keys: "[MouseLeft]" });
    if (modifier !== undefined) {
      await userEvent.keyboard(`{/${modifier}}`);
    }
  }

  async function select(id: string, modifier?: "Alt") {
    await clickAt(stand(id).position, modifier);
    await expect.poll(handleShown).toBe(true);
  }

  function drawnAt(id: string): TablePoint {
    const at = getScene()?.getObjectByName(`stand:${id}`)?.position;
    return { x: Math.round(at?.x ?? Number.NaN), y: Math.round(-(at?.z ?? Number.NaN)) };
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

  it("[rotate.handle#north] a selected stand facing north has its handle at (0, -27.5)", async () => {
    const id = await showNewGame();

    await select(id);

    expect(handleOffFrom({ x: 0, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#turned] a turned oval has its handle at (55, 0)", async () => {
    await show(tableWith(standAt(A, { shape: "oval", width: 35, depth: 60 }, 100, 0, 900)));

    await select(A);

    expect(handleOffFrom({ x: 55, y: 0 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#hidden] no handle with nothing selected or two units facing different ways", async () => {
    await show(tableWith(rectStand(A, 0), { ...rectStand(B, -200), facing: 900 }));
    await frames(2);
    expect(handleShown()).toBe(false);

    await clickAt(stand(A).position);
    await clickAt(stand(B).position, "Shift");
    await frames(2);

    expect(selectedStands()).toEqual([A, B]);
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
    expect(handleOffFrom({ x: stand(id).position.x, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#regiment] the 7-stand regiment has its handle at (25, -77.5)", async () => {
    await show(regimentOfSeven());

    await select(S5);

    expect(handleOffFrom({ x: 25, y: -77.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#skirmish] a skirmish pair has its handle at (50, -27.5)", async () => {
    await show(skirmishPair(100));

    await select(A);

    expect(handleOffFrom({ x: 50, y: -27.5 })).toBeLessThanOrEqual(0.5);
  });

  it("[rotate.handle#regiment-stand] no handle for one Alt-selected stand of a regiment", async () => {
    await show(regimentOfSeven());

    await clickAt(stand(S5).position, "Alt");
    await frames(2);

    expect(selectedStands()).toEqual([S5]);
    expect(handleShown()).toBe(false);
  });

  it("[rotate.drag#east] dragging the handle to (-100, 0) applies one unit.rotate to 900", async () => {
    const id = await showNewGame();
    await select(id);

    await turnTowards({ x: -100, y: 0 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("unit.rotate");
    expect(stand(id).facing).toBe(900);
    await expect.poll(() => drawnFacing(id)).toBe(900);
    expect(selectedStands()).toEqual([id]);
  });

  it("[rotate.drag#precision] the stand is drawn at 733, then 750 with Shift", async () => {
    const id = await showNewGame();
    await select(id);

    await turnTowards({ x: -100, y: -30 });
    await expect.poll(() => drawnFacing(id)).toBe(733);
    await userEvent.keyboard("{Shift>}");
    await expect.poll(() => drawnFacing(id)).toBe(750);

    expect(stand(id).facing).toBe(0);
    expect(commandCount()).toBe(0);
  });

  it("[rotate.drag#escape] Escape restores the facing and keeps the selection", async () => {
    const id = await showNewGame();
    await select(id);
    await turnTowards({ x: -100, y: 0 });
    await expect.poll(() => drawnFacing(id)).toBe(900);

    await userEvent.keyboard("{Escape}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(drawnFacing(id)).toBe(0);
    expect(stand(id).facing).toBe(0);
    expect(commandCount()).toBe(0);
    expect(selectedStands()).toEqual([id]);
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
      { target, coords: over({ x: -100, y: 0 }) },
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
    await turnTowards({ x: -100, y: 0 });
    await expect.poll(() => drawnFacing(id)).toBe(900);

    await userEvent.keyboard("e");

    expect(commandCount()).toBe(0);
    expect(drawnFacing(id)).toBe(900);
  });

  it("[rotate.drag#edge] a turn toward (892, -10) stops at 23 by the table edge", async () => {
    await show(tableWith(rectStand(A, 902)));
    await select(A);

    await turnTowards({ x: 892, y: -10 });
    await expect.poll(() => drawnFacing(A)).toBe(23);
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(stand(A).facing).toBe(23);
    expect(commandCount()).toBe(1);
  });

  it("[rotate.drag#regiment] the rank turns about its centre with one unit.rotate", async () => {
    await show(rank());
    await select(A);

    await turnTowards({ x: -75, y: 0 });
    await expect.poll(() => drawnAt(A)).toEqual({ x: 25, y: 25 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("unit.rotate");
    expect([A, B, C].map((id) => [stand(id).position, stand(id).facing])).toEqual([
      [{ x: 25, y: 25 }, 900],
      [{ x: 25, y: 0 }, 900],
      [{ x: 25, y: -25 }, 900],
    ]);
    await expect
      .poll(() => [A, B, C].map(drawnAt))
      .toEqual([
        { x: 25, y: 25 },
        { x: 25, y: 0 },
        { x: 25, y: -25 },
      ]);
  });

  it("[rotate.drag#stand] one Alt-selected skirmish stand turns alone with stand.rotate", async () => {
    await show(skirmishPair(50));
    await select(A, "Alt");

    await turnTowards({ x: 0, y: 100 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(commandCount()).toBe(1);
    expect(window.__wargaming?.lastCommandType()).toBe("stand.rotate");
    expect(stand(A).facing).toBe(1800);
    expect(stand(B).facing).toBe(0);
  });
});
