import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWith, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { Box3, type Camera, type Object3D, Quaternion, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  canvasElement,
  frames,
  mountedCamera,
  pixelOf,
  tablePointAt,
} from "#test/browser/view-helpers.ts";

type TablePoint = { x: number; y: number };

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const RANK = "rank-00000000000000000";
const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const REAR_LEFT: TablePoint = { x: -23.1, y: -23.1 };
const REAR_RIGHT: TablePoint = { x: 73.1, y: -23.1 };
const GHOST_PREFIX = "stand-ghost:";
/** How far the wheel label is raised above its anchor, in px. */
const LABEL_RAISE = 24;

/** The rank of `state.wheel-units#right`: 3 files of 25 × 25 mm stands `A`, `B` and `C`. */
function rank(): GameState {
  const unit = unitOf(RANK, [A, B, C], { type: "close-order", files: 3 });
  const members = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25), standAt(C, SQUARE_25, 50)];
  return tableWithUnits({ unit, stands: members });
}

/** The units `U1` and `U2` of `state.wheel-frame#group`: two ranks of three, 100 mm apart. */
function line(): GameState {
  const files = { type: "close-order", files: 3 } as const;
  const members = (name: string, x: number) =>
    [0, 25, 50].map((dx, index) =>
      standAt(`stand-${name}-${index}`.padEnd(21, "0"), SQUARE_25, x + dx),
    );
  const unit = (name: string, stands: Stand[]) =>
    unitOf(
      `unit-${name}`.padEnd(21, "0"),
      stands.map(({ id }) => id),
      files,
    );
  const u1 = members("U1", 0);
  const u2 = members("U2", 100);
  return tableWithUnits({ unit: unit("U1", u1), stands: u1 }, { unit: unit("U2", u2), stands: u2 });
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

/** Where an object is drawn, as a table point. */
function drawn(object: Object3D | undefined): TablePoint {
  const at = object?.getWorldPosition(new Vector3()) ?? new Vector3(Number.NaN, 0, Number.NaN);
  return { x: at.x, y: -at.z };
}

function offBy(actual: TablePoint | undefined | null, expected: TablePoint): number {
  return actual === undefined || actual === null
    ? Number.POSITIVE_INFINITY
    : Math.max(Math.abs(actual.x - expected.x), Math.abs(actual.y - expected.y));
}

/** The facing the stand is drawn at, in tenths of a degree (0 to 3599), from its forward axis. */
// Euler angles flip past 90°, so the facing is read from where the stand's front points.
function drawnFacing(id: string): number {
  const stand = getScene()?.getObjectByName(`stand:${id}`);
  const forward = new Vector3(0, 0, -1).applyQuaternion(
    stand?.getWorldQuaternion(new Quaternion()) ?? new Quaternion(Number.NaN),
  );
  const degrees = (Math.atan2(forward.x, -forward.z) * 180) / Math.PI;
  return (Math.round(degrees * 10) + 3600) % 3600;
}

function handle(side: "left" | "right"): Object3D | undefined {
  return getScene()?.getObjectByName(`wheel-handle:${side}`);
}

function wheelLabel() {
  return page.getByTestId("wheel-label");
}

/** Whether any ghost, the arc or a visible wheel label is shown. */
function feedbackShown(): boolean {
  return (
    named(GHOST_PREFIX).length > 0 ||
    named("wheel-arc").length > 0 ||
    !wheelLabel().element().hasAttribute("hidden") ||
    window.__wargaming?.getWheelFeedback() !== null
  );
}

describe("wheel feedback", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, units: "in" | "cm") {
    await resetTheme();
    localStorage.setItem("wargaming.units", `"${units}"`);
    store = createAppStore(game);
    await render(<App store={store} />);
    view = await mountedCamera();
    for (const { id } of game.stands) {
      await expect.poll(() => getScene()?.getObjectByName(`stand:${id}`)).toBeTruthy();
    }
  }

  /** Clicks the stands in turn, Shift held from the second on, and waits for the wheel handles. */
  async function select(...ids: string[]) {
    for (const [index, id] of ids.entries()) {
      const at = store.getState().stands.find((stand) => stand.id === id)?.position;
      if (index > 0) {
        await userEvent.keyboard("{Shift>}");
      }
      await userEvent.pointer({
        target: canvasElement(),
        coords: pixelOf(view, at ?? { x: -500, y: 300 }),
        keys: "[MouseLeft]",
      });
      await userEvent.keyboard("{/Shift}");
    }
    await expect.poll(() => handle("left")?.visible).toBe(true);
  }

  /** Presses the left button over the wheel handle at `from` and moves to over `point`. */
  async function wheelTowards(from: TablePoint, point: TablePoint) {
    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, point) },
    ]);
    await expect.element(wheelLabel()).toBeVisible();
    await frames(2);
  }

  /** The table point under the label's anchor: its centre, lowered by its raise. */
  function labelAnchor(): TablePoint | null {
    const box = wheelLabel().element().getBoundingClientRect();
    const canvas = canvasElement().getBoundingClientRect();
    return tablePointAt(view, {
      x: box.left + box.width / 2 - canvas.left,
      y: box.top + box.height / 2 + LABEL_RAISE - canvas.top,
    });
  }

  afterEach(async () => {
    await userEvent.keyboard("{/Shift}");
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it('[wheel.feedback#label] ghosts at the start, a 75 mm arc and 4.6" at (62.5, 87.5)', async () => {
    await show(rank(), "in");
    await select(A);

    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });

    const ghosts = [A, B, C].map((id) => getScene()?.getObjectByName(`${GHOST_PREFIX}${id}`));
    expect(named(GHOST_PREFIX)).toHaveLength(3);
    expect(offBy(drawn(ghosts[0]), { x: 0, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(ghosts[1]), { x: 25, y: 0 })).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(ghosts[2]), { x: 50, y: 0 })).toBeLessThanOrEqual(0.5);

    const feedback = window.__wargaming?.getWheelFeedback();
    expect(offBy(feedback?.pivot, { x: 62.5, y: 12.5 })).toBeLessThanOrEqual(1);
    expect(feedback?.radius).toBeCloseTo(75);
    expect(offBy(feedback?.from, { x: -12.5, y: 12.5 })).toBeLessThanOrEqual(1);
    expect(offBy(feedback?.to, { x: 62.5, y: 87.5 })).toBeLessThanOrEqual(1);
    expect(feedback?.distanceMm).toBeCloseTo(117.8, 1);
    const [arc] = named("wheel-arc");
    const bounds = arc && new Box3().setFromObject(arc, true);
    expect(
      bounds && offBy({ x: bounds.min.x, y: -bounds.max.z }, { x: -12.5, y: 12.5 }),
    ).toBeLessThanOrEqual(2);
    expect(
      bounds && offBy({ x: bounds.max.x, y: -bounds.min.z }, { x: 62.5, y: 87.5 }),
    ).toBeLessThanOrEqual(2);

    await expect.element(wheelLabel()).toHaveTextContent('4.6"');
    expect(offBy(labelAnchor(), { x: 62.5, y: 87.5 })).toBeLessThanOrEqual(1);

    expect(handle("left")?.visible).toBe(true);
    expect(offBy(drawn(handle("left")), { x: 26.9, y: 98.1 })).toBeLessThanOrEqual(1);
    expect(handle("right")?.visible).toBe(false);
    expect(getScene()?.getObjectByName("rotate-handle")?.visible).toBe(false);
  });

  it("[wheel.feedback#centimetres] wheeling back with the other handle reads 11.8 cm at (-12.5, 87.5)", async () => {
    await show(rank(), "cm");
    await select(A);

    await wheelTowards(REAR_RIGHT, { x: 23.1, y: 98.1 });

    await expect.element(wheelLabel()).toHaveTextContent("11.8 cm");
    expect(offBy(labelAnchor(), { x: -12.5, y: 87.5 })).toBeLessThanOrEqual(1);
  });

  it('[wheel.feedback#group] a line of two units shows six ghosts and reads 10.8"', async () => {
    const game = line();
    await show(game, "in");
    const [u1, u2] = game.units;
    await select(u1?.standIds[0] ?? "", u2?.standIds[0] ?? "");

    await wheelTowards(REAR_LEFT, { x: 126.9, y: 198.1 });

    expect(named(GHOST_PREFIX)).toHaveLength(6);
    await expect.element(wheelLabel()).toHaveTextContent('10.8"');
    expect(window.__wargaming?.getWheelFeedback()?.distanceMm).toBeCloseTo(274.9, 1);
  });

  it('[wheel.feedback#edge] a wheel stopped by the table edge reads 1.5" or 1.6"', async () => {
    await show(tableWith(standAt(A, SQUARE_25, 902)), "in");
    await select(A);

    await wheelTowards({ x: 878.9, y: -23.1 }, { x: 914.5, y: 62.9 });

    expect(drawnFacing(A)).toBeGreaterThanOrEqual(900);
    expect(drawnFacing(A)).toBeLessThanOrEqual(925);
    expect(['1.5"', '1.6"']).toContain(wheelLabel().element().textContent);
  });

  it("[wheel.feedback#ends] release removes the ghosts, arc and label, and both handles return", async () => {
    await show(rank(), "in");
    await select(A);
    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });
    expect(feedbackShown()).toBe(true);

    await userEvent.pointer({ keys: "[/MouseLeft]" });

    await expect.poll(feedbackShown).toBe(false);
    await frames(3);
    expect(feedbackShown()).toBe(false);
    expect(handle("left")?.visible).toBe(true);
    expect(handle("right")?.visible).toBe(true);
    // The rank now faces 900 with its rear at x = 37.5, from y = 12.5 to 87.5.
    expect(offBy(drawn(handle("left")), { x: 26.9, y: 98.1 })).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(handle("right")), { x: 26.9, y: 1.9 })).toBeLessThanOrEqual(0.5);
  });

  it("[wheel.feedback#ends] Escape removes the ghosts, arc and label, and both handles return", async () => {
    await show(rank(), "in");
    await select(A);
    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });
    expect(feedbackShown()).toBe(true);

    await userEvent.keyboard("{Escape}");

    await expect.poll(feedbackShown).toBe(false);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(3);
    expect(feedbackShown()).toBe(false);
    expect(handle("left")?.visible).toBe(true);
    expect(handle("right")?.visible).toBe(true);
    expect(offBy(drawn(handle("left")), REAR_LEFT)).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(handle("right")), REAR_RIGHT)).toBeLessThanOrEqual(0.5);
  });
});
