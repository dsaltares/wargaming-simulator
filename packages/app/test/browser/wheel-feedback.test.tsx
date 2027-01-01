import type { GameState } from "@wargaming/core/model/game-state.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { Box3, type Camera, type Object3D, Vector3 } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf, tablePointAt } from "./view-helpers.ts";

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

  /** Clicks the stand and waits for the wheel handles. */
  async function select(id: string) {
    const at = store.getState().stands.find((stand) => stand.id === id)?.position;
    await userEvent.pointer({
      target: canvasElement(),
      coords: pixelOf(view, at ?? { x: -500, y: 300 }),
      keys: "[MouseLeft]",
    });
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

  it("[wheel.feedback#ends] Escape, then a release, removes the ghosts, arc and label, and both handles return", async () => {
    await show(rank(), "cm");
    await select(A);
    await wheelTowards(REAR_LEFT, { x: 26.9, y: 98.1 });
    expect(feedbackShown()).toBe(true);
    await expect.element(wheelLabel()).toHaveTextContent("11.8 cm");

    await userEvent.keyboard("{Escape}");

    await expect.poll(feedbackShown).toBe(false);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await frames(3);
    expect(feedbackShown()).toBe(false);
    expect(handle("left")?.visible).toBe(true);
    expect(handle("right")?.visible).toBe(true);
    expect(offBy(drawn(handle("left")), REAR_LEFT)).toBeLessThanOrEqual(0.5);
    expect(offBy(drawn(handle("right")), REAR_RIGHT)).toBeLessThanOrEqual(0.5);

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
});
