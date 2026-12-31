import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import {
  A,
  bridge,
  CLOSE_VIEW,
  dragOver,
  drawn,
  gameWith,
  label,
  rect,
  type ShowOptions,
  showMeasuring,
  type TablePoint,
} from "./measure-helpers.tsx";
import { canvasElement, pixelOf } from "./view-helpers.ts";

const RING_MM = 1;

function ring(): PlanePoint[] {
  return bridge().getMeasurement()?.ring ?? [];
}

function segmentDistance(p: TablePoint, a: PlanePoint, b: PlanePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy), 0), 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** How close the drawn ring passes to a table point; infinite with no ring. */
function ringOffBy(point: TablePoint): number {
  const points = ring();
  return points.reduce(
    (best, a, i) => Math.min(best, segmentDistance(point, a, points[(i + 1) % points.length] ?? a)),
    Number.POSITIVE_INFINITY,
  );
}

describe("the range ring", () => {
  let view: Camera;

  async function show(game: GameState, options: Omit<ShowOptions, "key">) {
    ({ view } = await showMeasuring(game, { ...options, key: "KeyR" }));
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it('[measure.range#stand] a square base grows by 4.0" with round corners', async () => {
    await show(gameWith(rect(A, 0)), { units: "in", camera: CLOSE_VIEW });

    await dragOver(view, { x: 0, y: 0 }, { x: 0, y: 114.1 });

    await expect.element(label()).toHaveTextContent('4.0"');
    for (const point of [
      { x: 0, y: 114.1 },
      { x: 114.1, y: 0 },
      { x: 0, y: -114.1 },
      { x: -114.1, y: 0 },
      { x: 84.3, y: 84.3 },
    ]) {
      expect(ringOffBy(point)).toBeLessThanOrEqual(RING_MM);
    }
    expect(drawn("measure-ring")).toBe(true);
  });

  it("[measure.range] the label sits at the pointer's end, and the ring follows while dragging", async () => {
    await show(gameWith(rect(A, 0)), { units: "in", camera: CLOSE_VIEW });
    const target = canvasElement();

    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 0, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 60, y: 0 }) },
    ]);

    await expect.poll(() => ringOffBy({ x: 60, y: 0 })).toBeLessThanOrEqual(RING_MM);
    expect(bridge().getMeasurement()?.dragging).toBe(true);
    await expect.element(label()).toBeVisible();
    const box = label().element().getBoundingClientRect();
    const canvas = target.getBoundingClientRect();
    const end = pixelOf(view, { x: 60, y: 0 });
    expect(Math.abs(box.left + box.width / 2 - canvas.left - end.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.top + box.height / 2 - canvas.top - end.y)).toBeLessThanOrEqual(1);
  });
});
