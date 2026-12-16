import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  standAt as placedStand,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import {
  Box3,
  type Camera,
  CylinderGeometry,
  Mesh,
  type Object3D,
  Raycaster,
  Vector3,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, mountedCamera, pixelOf } from "./view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const SKIRMISH_ID = "skirmish-unit-000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const ROUND_25 = { shape: "round", diameter: 25 } as const;
const GHOST_PREFIX = "stand-ghost:";

describe("move feedback", () => {
  let store: AppStore;
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  afterEach(async () => {
    unsubscribe();
    await userEvent.keyboard("{/Shift}{/Alt}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  function standAt(id: string): TablePoint {
    const found = store.getState().stands.find((stand) => stand.id === id);
    if (found === undefined) {
      throw new Error(`No stand ${id}`);
    }
    return found.position;
  }

  /** Presses the left button over a stand's centre and moves to the pixel over `to`. */
  async function grab(id: string, to: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, standAt(id)), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, to) },
    ]);
  }

  /** The scene's objects whose name starts with `prefix`. */
  function named(prefix: string): Object3D[] {
    const found: Object3D[] = [];
    getScene()?.traverse((object) => {
      if (object.name.startsWith(prefix)) {
        found.push(object);
      }
    });
    return found;
  }

  function ghost(id: string): Object3D {
    const object = getScene()?.getObjectByName(`${GHOST_PREFIX}${id}`);
    if (object === undefined) {
      throw new Error(`No ghost for ${id}`);
    }
    return object;
  }

  /** Where an object is drawn, as a table point. */
  function drawn(object: Object3D): TablePoint {
    const at = object.getWorldPosition(new Vector3());
    return { x: at.x, y: -at.z };
  }

  /** The object's footprint on the table: its size across x and along y, in mm. */
  function footprint(object: Object3D): TablePoint {
    const size = new Box3().setFromObject(object, true).getSize(new Vector3());
    return { x: size.x, y: size.z };
  }

  /** Whether a ray straight down onto the object's centre hits any of its meshes. */
  function picked(object: Object3D): boolean {
    const at = object.getWorldPosition(new Vector3());
    const ray = new Raycaster(new Vector3(at.x, 100, at.z), new Vector3(0, -1, 0));
    return ray.intersectObject(object, true).length > 0;
  }

  /** Whether the object is drawn as a cylinder: a round or oval base. */
  function cylindrical(object: Object3D): boolean {
    let found = false;
    object.traverse((part) => {
      found ||= part instanceof Mesh && part.geometry instanceof CylinderGeometry;
    });
    return found;
  }

  function offBy(actual: TablePoint, expected: TablePoint): number {
    return Math.max(Math.abs(actual.x - expected.x), Math.abs(actual.y - expected.y));
  }

  it("[drag.ghost#shown] a 25 mm ghost stays at the start while the stand is drawn moved", async () => {
    await show(newGame());
    expect(window.__wargaming?.getMoveFeedback()).toBeNull();

    await grab(NEW_GAME_STAND_ID, { x: 150, y: 50 });
    await expect.poll(() => named(GHOST_PREFIX)).toHaveLength(1);

    const shown = ghost(NEW_GAME_STAND_ID);
    expect(offBy(drawn(shown), { x: 0, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(shown.rotation.y).toBeCloseTo(0);
    const size = footprint(shown);
    expect(size.x).toBeCloseTo(25, 1);
    expect(size.y).toBeCloseTo(25, 1);
    expect(cylindrical(shown)).toBe(false);
    expect(picked(shown)).toBe(false);
    const stand = getScene()?.getObjectByName(`stand:${NEW_GAME_STAND_ID}`);
    expect(stand && offBy(drawn(stand), { x: 150, y: 50 })).toBeLessThanOrEqual(2);
    expect(applied).toEqual([]);

    const feedback = window.__wargaming?.getMoveFeedback();
    expect(feedback?.ghosts).toEqual([
      { standId: NEW_GAME_STAND_ID, position: { x: 0, y: 0 }, facing: 0, base: SQUARE_25 },
    ]);
    expect(offBy(feedback?.to ?? { x: Number.NaN, y: 0 }, { x: 150, y: 50 })).toBeLessThanOrEqual(
      2,
    );

    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await expect.poll(() => window.__wargaming?.getMoveFeedback()).toBeNull();
  });

  it("[drag.ghost#group] two ghosts at the starts and one move line from A's start", async () => {
    await show(tableWith(placedStand(A, SQUARE_25, 0), placedStand(B, SQUARE_25, -200)));
    await userEvent.keyboard("{Shift>}");
    for (const id of [A, B]) {
      await userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, standAt(id)),
        keys: "[MouseLeft]",
      });
    }
    await userEvent.keyboard("{/Shift}");

    await grab(A, { x: 100, y: 100 });
    await expect.poll(() => named(GHOST_PREFIX)).toHaveLength(2);

    expect(offBy(drawn(ghost(A)), { x: 0, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(ghost(B)), { x: -200, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(named("move-line")).toHaveLength(1);
    const feedback = window.__wargaming?.getMoveFeedback();
    expect(feedback?.from).toEqual({ x: 0, y: 0 });
    expect(offBy(feedback?.to ?? { x: Number.NaN, y: 0 }, { x: 100, y: 100 })).toBeLessThanOrEqual(
      2,
    );
    const [line] = named("move-line");
    const middle = line && new Box3().setFromObject(line, true).getCenter(new Vector3());
    expect(middle && offBy({ x: middle.x, y: -middle.z }, { x: 50, y: 50 })).toBeLessThanOrEqual(2);
  });

  it("[drag.ghost#alt] Alt-dragging one skirmish stand shows one round 25 mm ghost", async () => {
    await show(
      tableWithUnits({
        unit: unitOf(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
        stands: [placedStand(A, ROUND_25, 0), placedStand(B, ROUND_25, 50)],
      }),
    );

    await userEvent.keyboard("{Alt>}");
    await grab(A, { x: 0, y: 100 });
    await expect.poll(() => named(GHOST_PREFIX)).toHaveLength(1);

    const shown = ghost(A);
    expect(offBy(drawn(shown), { x: 0, y: 0 })).toBeLessThanOrEqual(0.5);
    const size = footprint(shown);
    expect(size.x).toBeCloseTo(25, 1);
    expect(size.y).toBeCloseTo(25, 1);
    expect(cylindrical(shown)).toBe(true);
    expect(picked(shown)).toBe(false);
    expect(window.__wargaming?.getMoveFeedback()?.ghosts).toEqual([
      { standId: A, position: { x: 0, y: 0 }, facing: 0, base: ROUND_25 },
    ]);
  });
});
