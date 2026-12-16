import type { Die } from "@wargaming/core/model/dice.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { type DiePose, restPose } from "#/logic/dice-tray.ts";
import { tumblePose } from "#/logic/dice-tumble.ts";
import { attachDiceAnimation, type DiceAnimation } from "#/renderer/dice-animation-edge.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { frames } from "./view-helpers.ts";

const FRAME_SECONDS = 0.016;
const FAILED_ROLL: Die[] = [1, 4, 2, 6].map((face) => ({ kind: "d6", face }));
const RADIANS_TO_DEGREES = 180 / Math.PI;

function d6s(count: number): Die[] {
  return Array.from({ length: count }, (_, i) => ({ kind: "d6", face: (i % 6) + 1 }));
}

function rollDice(store: AppStore, dice: Die[], target: number | null, seed: number) {
  expect(store.dispatch({ type: "dice.roll", args: { dice, target, seed } }).ok).toBe(true);
}

/** Steps 16 ms frames until `ms` have passed. */
function step(animation: DiceAnimation, ms: number) {
  for (let passed = 0; passed < ms; passed += FRAME_SECONDS * 1000) {
    animation.update(FRAME_SECONDS);
  }
}

function distance(a: DiePose, b: DiePose): { mm: number; degrees: number } {
  const { position: p, rotation: q } = a;
  const { position: r, rotation: s } = b;
  const mm = Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z);
  const dot = Math.min(1, Math.abs(q.x * s.x + q.y * s.y + q.z * s.z + q.w * s.w));
  return { mm, degrees: 2 * Math.acos(dot) * RADIANS_TO_DEGREES };
}

function poseOf(animation: DiceAnimation, i: number): DiePose {
  const pose = animation.pose(i);
  if (pose === undefined) {
    throw new Error(`No die ${i}`);
  }
  return pose;
}

function restOf(store: AppStore, i: number): DiePose {
  const { table, rolls } = store.getState();
  const die = rolls.at(-1)?.dice[i];
  if (die === undefined) {
    throw new Error(`No die ${i}`);
  }
  return restPose(table, i, die);
}

function atRest(animation: DiceAnimation, store: AppStore, i: number): boolean {
  const { mm, degrees } = distance(poseOf(animation, i), restOf(store, i));
  return mm < 0.01 && degrees < 0.01;
}

function expectPoseClose(actual: DiePose, expected: DiePose) {
  const { mm, degrees } = distance(actual, expected);
  expect(mm).toBeLessThan(0.01);
  expect(degrees).toBeLessThan(0.01);
}

function dieNames(): string[] {
  const names: string[] = [];
  getScene()?.traverse((object) => {
    if (object.name.startsWith("die:")) {
      names.push(object.name);
    }
  });
  return names.sort();
}

describe("the dice tumble", () => {
  let store: AppStore;
  let animation: DiceAnimation;
  let reducedMotion: boolean;

  beforeEach(() => {
    store = createAppStore(createNewGame());
    reducedMotion = false;
    animation = attachDiceAnimation({
      store,
      invalidate: () => undefined,
      prefersReducedMotion: () => reducedMotion,
    });
  });

  afterEach(() => animation.dispose());

  /** The game of `dice.tumble#reroll`: D6s showing 1, 4, 2 and 6 at rest, then failures rerolled. */
  function rerollFailures() {
    rollDice(store, FAILED_ROLL, 4, 7);
    step(animation, 1300);
    for (const i of [0, 1, 2, 3]) {
      expect(atRest(animation, store, i)).toBe(true);
    }
    const reroll = store.dispatch({
      type: "dice.reroll",
      args: { which: "failed", faces: [3, 5], seed: 12 },
    });
    expect(reroll.ok).toBe(true);
    step(animation, 300);
  }

  it("[dice.tumble#reroll] 300 ms after rerolling failures, only die:0 and die:2 are away from rest", () => {
    rerollFailures();

    expect(atRest(animation, store, 1)).toBe(true);
    expect(atRest(animation, store, 3)).toBe(true);
    expect(atRest(animation, store, 0)).toBe(false);
    expect(atRest(animation, store, 2)).toBe(false);
  });

  it("[dice.tumble#undo] undoing the reroll mid-tumble shows the earlier roll at rest after one frame", () => {
    rerollFailures();

    expect(store.undo()).toBe(true);
    step(animation, FRAME_SECONDS * 1000);

    expect(store.getState().rolls.at(-1)?.dice).toEqual(FAILED_ROLL);
    for (const i of [0, 1, 2, 3]) {
      expect(atRest(animation, store, i)).toBe(true);
    }
  });

  it("[dice.tumble#reduced-motion] with reduced motion, a roll of two D6s is at rest after one frame", () => {
    reducedMotion = true;

    rollDice(store, d6s(2), null, 7);
    step(animation, FRAME_SECONDS * 1000);

    expect(atRest(animation, store, 0)).toBe(true);
    expect(atRest(animation, store, 1)).toBe(true);
  });

  it("[dice.tumble#interrupted] a roll of two D6s 300 ms into a roll of five tumbles only its own dice from the start", () => {
    rollDice(store, d6s(5), null, 7);
    step(animation, 300);

    rollDice(store, d6s(2), null, 9);

    expect(animation.pose(2)).toBeUndefined();
    for (const i of [0, 1]) {
      expectPoseClose(poseOf(animation, i), tumblePose(9, i, restOf(store, i), 0));
    }
    step(animation, 160);
    for (const i of [0, 1]) {
      expectPoseClose(poseOf(animation, i), tumblePose(9, i, restOf(store, i), 160));
    }
  });

  it("any other store change puts tumbling dice at rest at once", () => {
    rollDice(store, d6s(1), null, 7);
    step(animation, 100);
    expect(atRest(animation, store, 0)).toBe(false);

    store.markSaved();

    expect(atRest(animation, store, 0)).toBe(true);
  });
});

describe("the dice tumble in the scene", () => {
  beforeEach(resetTheme);

  it("[dice.tumble#reduced-motion] the app shows a roll at rest at once when the player prefers reduced motion", async () => {
    const store = createAppStore(createNewGame());
    await render(<App store={store} prefersReducedMotion={() => true} />);
    await expect
      .poll(() => getScene()?.getObjectByName("dice-tray"), { timeout: 5000 })
      .toBeDefined();

    rollDice(store, d6s(2), null, 7);
    await expect.poll(() => window.__wargaming?.getDicePoses().length).toBe(2);
    await frames(2);

    const poses = window.__wargaming?.getDicePoses() ?? [];
    for (const [i, pose] of poses.entries()) {
      expectPoseClose(pose, restOf(store, i));
    }
  });

  it("[dice.tumble#interrupted] the app shows only die:0 and die:1 after a roll of two D6s interrupts a roll of five", async () => {
    const store = createAppStore(createNewGame());
    await render(<App store={store} prefersReducedMotion={() => false} />);
    await expect
      .poll(() => getScene()?.getObjectByName("dice-tray"), { timeout: 5000 })
      .toBeDefined();

    rollDice(store, d6s(5), null, 7);
    await expect.poll(() => dieNames().length).toBe(5);
    rollDice(store, d6s(2), null, 9);

    await expect.poll(() => dieNames()).toEqual(["die:0", "die:1"]);
  });
});
