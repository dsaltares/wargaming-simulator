import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  standAt as placedStand,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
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
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { CameraParams } from "#/logic/camera.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const SKIRMISH_ID = "skirmish-unit-000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const ROUND_25 = { shape: "round", diameter: 25 } as const;
const GHOST_PREFIX = "stand-ghost:";
const [S1 = "", S2 = "", S5 = ""] = [0, 1, 4].map((i) => REGIMENT_STAND_IDS[i]);
const CLOSE_VIEW: CameraParams = { focus: { x: 0, y: 0 }, distance: 500, yaw: 0, pitch: 0 };
/** How far the move label is raised above the grabbed stand's drawn centre, in px. */
const LABEL_RAISE = 24;

type ShowOptions = { units?: "in" | "cm"; camera?: CameraParams };

describe("move feedback", () => {
  let store: AppStore;
  let view: Camera;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, { units, camera }: ShowOptions = {}) {
    await resetTheme();
    if (units !== undefined) {
      localStorage.setItem("wargaming.units", `"${units}"`);
    }
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    await render(<App store={store} />);
    view = await mountedCamera();
    if (camera !== undefined) {
      window.__wargaming?.setCamera(camera);
      await frames(2);
      view = await mountedCamera();
    }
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

  function moveLabel() {
    return page.getByTestId("move-label");
  }

  /** The move line's ends: the feedback's `from` and `to`, NaN when none is shown. */
  function lineEnds(): { from: TablePoint; to: TablePoint } {
    const feedback = window.__wargaming?.getMoveFeedback();
    const none = { x: Number.NaN, y: Number.NaN };
    return { from: feedback?.from ?? none, to: feedback?.to ?? none };
  }

  /** Whether any ghost, the move line or a visible move label is shown. */
  function feedbackShown(): boolean {
    return (
      named(GHOST_PREFIX).length > 0 ||
      named("move-line").length > 0 ||
      !moveLabel().element().hasAttribute("hidden") ||
      window.__wargaming?.getMoveFeedback() !== null
    );
  }

  async function release() {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  }

  async function click(id: string) {
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, standAt(id)),
      keys: "[MouseLeft]",
    });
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

  it('[drag.distance#label] the move line runs from (0, 0) to (60, 80) and the label reads 3.9" there', async () => {
    await show(newGame(), { units: "in", camera: CLOSE_VIEW });

    await grab(NEW_GAME_STAND_ID, { x: 60, y: 80 });
    await expect.element(moveLabel()).toBeVisible();
    await expect.element(moveLabel()).toHaveTextContent('3.9"');

    const { from, to } = lineEnds();
    expect(offBy(from, { x: 0, y: 0 })).toBeLessThanOrEqual(1);
    expect(offBy(to, { x: 60, y: 80 })).toBeLessThanOrEqual(1);
    expect(named("move-line")).toHaveLength(1);
    await frames(2);
    const box = moveLabel().element().getBoundingClientRect();
    const canvas = canvasElement().getBoundingClientRect();
    const anchor = pixelOf(view, { x: 60, y: 80 });
    expect(Math.abs(box.left + box.width / 2 - canvas.left - anchor.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(box.top + box.height / 2 + LABEL_RAISE - canvas.top - anchor.y),
    ).toBeLessThanOrEqual(1);
  });

  it("[drag.distance#short] stopped short of B, the line runs to (75, 0) and the label reads 7.5 cm", async () => {
    await show(tableWith(placedStand(A, SQUARE_25, 0), placedStand(B, ROUND_25, 100)), {
      units: "cm",
    });

    await grab(A, { x: 100, y: 0 });
    await expect.element(moveLabel()).toBeVisible();
    await expect.element(moveLabel()).toHaveTextContent("7.5 cm");

    const { from, to } = lineEnds();
    expect(offBy(from, { x: 0, y: 0 })).toBeLessThanOrEqual(1);
    expect(offBy(to, { x: 75, y: 0 })).toBeLessThanOrEqual(1);
  });

  it('[drag.distance#edge] dragged beyond the table edge, the label reads 35.5"', async () => {
    await show(newGame(), { units: "in" });

    await grab(NEW_GAME_STAND_ID, { x: 950, y: 0 });
    await expect.element(moveLabel()).toBeVisible();
    await expect.element(moveLabel()).toHaveTextContent('35.5"');
    expect(window.__wargaming?.getMoveFeedback()?.length).toBeCloseTo(902, 0);
  });

  it("[drag.ghost#ends] release removes the ghost, the move line and the label", async () => {
    await show(newGame());

    await grab(NEW_GAME_STAND_ID, { x: 150, y: 50 });
    await expect.element(moveLabel()).toBeVisible();
    expect(feedbackShown()).toBe(true);
    await release();

    await expect.poll(feedbackShown).toBe(false);
    await frames(3);
    expect(feedbackShown()).toBe(false);
    expect(applied).toHaveLength(1);
  });

  it("[drag.ghost#ends] Escape removes the ghost, the move line and the label", async () => {
    await show(newGame());

    await grab(NEW_GAME_STAND_ID, { x: 150, y: 50 });
    await expect.element(moveLabel()).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await expect.poll(feedbackShown).toBe(false);
    await release();
    await frames(3);
    expect(feedbackShown()).toBe(false);
    expect(applied).toEqual([]);
  });

  it("[drag.ghost#none] a press and release without movement shows nothing", async () => {
    await show(newGame());
    const target = canvasElement();
    const at = pixelOf(view, { x: 0, y: 0 });

    await userEvent.pointer({ target, coords: at, keys: "[MouseLeft>]" });
    await frames(3);
    const pressed = feedbackShown();
    await release();
    await frames(3);

    expect(pressed).toBe(false);
    expect(feedbackShown()).toBe(false);
  });

  it("[drag.ghost#none] a swap drag shows nothing", async () => {
    await show(regimentOfSeven());

    await userEvent.keyboard("{Alt>}");
    await grab(S1, { x: 25, y: -25 });
    await expect
      .poll(() => getScene()?.getObjectByName(`stand-swap-target:${S5}`)?.visible)
      .toBe(true);
    await frames(3);

    expect(feedbackShown()).toBe(false);
  });

  it("[drag.ghost#none] several regiment stands that may not move show nothing", async () => {
    await show(regimentOfSeven());
    await userEvent.keyboard("{Alt>}");
    await click(S1);
    await userEvent.keyboard("{Shift>}");
    await click(S2);
    await userEvent.keyboard("{/Shift}");
    expect(window.__wargaming?.getSelection()).toEqual({ kind: "stands", ids: [S1, S2] });

    await grab(S1, { x: 25, y: -25 });
    await frames(3);

    expect(feedbackShown()).toBe(false);
  });
});
