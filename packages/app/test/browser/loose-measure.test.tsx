import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { Camera } from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import type { AppStore } from "#/shell/app-store.ts";
import {
  bridge,
  CLOSE_VIEW,
  dragOver,
  gameWith,
  label,
  type ShowOptions,
  showMeasuring,
  type TablePoint,
} from "./measure-helpers.tsx";

const T = "L1ooseXq8_Pw3rTz-k7L5";
const END_MM = 1;

/** A game with no stands and the objective `T` at `at`. */
function tokenAt(at: TablePoint): GameState {
  return { ...gameWith(), looseTokens: [{ id: T, kind: "objective", position: at }] };
}

function distanceTo(at: PlanePoint | undefined, point: TablePoint): number {
  return at === undefined ? Number.POSITIVE_INFINITY : Math.hypot(at.x - point.x, at.y - point.y);
}

describe("measuring to a loose token", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, key: ShowOptions["key"]) {
    ({ store, view } = await showMeasuring(game, { units: "in", camera: CLOSE_VIEW, key }));
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[loose.measure#ruler] the ruler ends on the token's disc edge", async () => {
    await show(tokenAt({ x: 100, y: 0 }), "KeyM");

    await dragOver(view, { x: -21.6, y: 0 }, { x: 100, y: 0 });

    const ruler = bridge().getMeasurement()?.ruler;
    expect(distanceTo(ruler?.from, { x: -21.6, y: 0 })).toBeLessThanOrEqual(END_MM);
    expect(distanceTo(ruler?.to, { x: 80, y: 0 })).toBeLessThanOrEqual(END_MM);
    await expect.element(label()).toHaveTextContent('4.0"');
  });

  it("[loose.measure#range] the ring around a token is a 121.6 mm circle", async () => {
    await show(tokenAt({ x: 0, y: 0 }), "KeyR");

    await dragOver(view, { x: 0, y: 0 }, { x: 0, y: 121.6 });

    await expect.element(label()).toHaveTextContent('4.0"');
    const ring = bridge().getMeasurement()?.ring ?? [];
    expect(ring.length).toBeGreaterThan(0);
    for (const point of ring) {
      expect(Math.abs(Math.hypot(point.x, point.y) - 121.6)).toBeLessThanOrEqual(END_MM);
    }
  });

  it("[loose.measure] removing the anchored token clears the measurement", async () => {
    await show(tokenAt({ x: 0, y: 0 }), "KeyR");
    await dragOver(view, { x: 0, y: 0 }, { x: 0, y: 121.6 });
    await expect.element(label()).toHaveTextContent('4.0"');

    store.dispatch({ type: "loose.remove", args: { tokenIds: [T] } });

    await expect.poll(() => bridge().getMeasurement()?.shown ?? null).toBeNull();
    await expect.element(label()).not.toBeVisible();
  });
});
