import { describe, expect, it } from "vitest";
import {
  type BounceSchedule,
  type BounceStep,
  bounceChanged,
  FIRST_PER_FRAME,
  IDLE_BOUNCE,
  updateBounce,
} from "#/logic/bounce-schedule.ts";

const FRAME = 16;

function run(schedule: BounceSchedule, frames: number, dt = FRAME, busy = false): BounceStep[] {
  const steps: BounceStep[] = [];
  let current = schedule;
  for (let i = 0; i < frames; i++) {
    const next = updateBounce(current, { dt, busy });
    steps.push(next);
    current = next.schedule;
  }
  return steps;
}

function last(steps: BounceStep[]): BounceSchedule {
  const final = steps.at(-1);
  if (!final) {
    throw new Error("no frames");
  }
  return final.schedule;
}

function untilWorking(total: number): BounceSchedule {
  return last(run(bounceChanged(total), 300 / FRAME));
}

describe("bounce schedule", () => {
  it("[light.bounce-update#restart] a second change drops the unfinished result and waits 300 ms again", () => {
    const working = last(run(untilWorking(200), 3));
    expect(working.phase).toBe("working");
    expect(working.next).toBe(4 * FIRST_PER_FRAME);

    const restarted = bounceChanged(200);
    const waiting = run(restarted, Math.floor(299 / FRAME));
    expect(waiting.every((s) => s.work === null && !s.finished && s.needsFrame)).toBe(true);

    const after = run(last(waiting), 1);
    expect(after.map((s) => s.work)).toEqual([{ start: 0, count: FIRST_PER_FRAME }]);
    const rest = run(last(after), 200);
    const finishing = rest.filter((s) => s.finished);
    expect(finishing).toHaveLength(1);
    expect(rest.flatMap((s) => (s.work ? [s.work.count] : [])).reduce((a, b) => a + b, 0)).toBe(
      200 - FIRST_PER_FRAME,
    );
  });

  it("[light.bounce-update] nothing is worked out in the first 300 ms after a change", () => {
    const steps = run(bounceChanged(100), 18);
    expect(steps.every((s) => s.work === null)).toBe(true);
    expect(updateBounce(last(steps), { dt: FRAME, busy: false }).work).toEqual({
      start: 0,
      count: FIRST_PER_FRAME,
    });
  });

  it("[light.bounce-update] works the grid out in ranges and replaces the result once, when finished", () => {
    const steps = run(untilWorking(40), 4);
    expect(steps.map((s) => s.work)).toEqual([
      { start: 16, count: 16 },
      { start: 32, count: 8 },
      null,
      null,
    ]);
    expect(steps.map((s) => s.finished)).toEqual([false, true, false, false]);
    expect(steps[1]?.schedule.phase).toBe("done");
  });

  it("[light.bounce-update] while the player is busy nothing is worked out, and it goes on from where it was", () => {
    const working = last(run(untilWorking(200), 2));
    const busy = run(working, 10, FRAME, true);
    expect(busy.every((s) => s.work === null && s.needsFrame)).toBe(true);
    expect(last(busy).next).toBe(working.next);
    expect(updateBounce(last(busy), { dt: FRAME, busy: false }).work).toEqual({
      start: working.next,
      count: FIRST_PER_FRAME,
    });
  });

  it("[light.bounce-update] the wait does not run on while the player is busy", () => {
    const waiting = run(bounceChanged(100), 10);
    const busy = run(last(waiting), 20, FRAME, true);
    expect(last(busy).quiet).toBe(last(waiting).quiet);
    expect(run(last(busy), 8).every((s) => s.work === null)).toBe(true);
  });

  it("[light.bounce-update] halves the probes per frame, down to 1, while frames take longer than 50 ms", () => {
    const counts = run(untilWorking(1000), 7, 80).map((s) => s.work?.count);
    expect(counts).toEqual([8, 4, 2, 1, 1, 1, 1]);
  });

  it("[light.bounce-update] keeps the probes per frame while frames are fast", () => {
    const slow = last(run(untilWorking(1000), 2, 80));
    expect(run(slow, 3).map((s) => s.work?.count)).toEqual([4, 4, 4]);
  });

  it("[light.bounce-update] a slow frame after a busy one is not counted against the work", () => {
    const working = last(run(untilWorking(1000), 1));
    const busy = last(run(working, 1, 80, true));
    expect(updateBounce(busy, { dt: 80, busy: false }).work?.count).toBe(FIRST_PER_FRAME);
  });

  it("[light.bounce-update] nothing asks for a frame once idle or done", () => {
    expect(run(IDLE_BOUNCE, 5).every((s) => !s.needsFrame && s.work === null)).toBe(true);
    const done = last(run(untilWorking(16), 1));
    expect(done.phase).toBe("done");
    expect(run(done, 5).every((s) => !s.needsFrame && s.work === null && !s.finished)).toBe(true);
  });
});
