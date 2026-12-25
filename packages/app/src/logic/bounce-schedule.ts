export type BouncePhase = "idle" | "waiting" | "working" | "done";

export type BounceSchedule = {
  phase: BouncePhase;
  total: number;
  quiet: number;
  next: number;
  perFrame: number;
  baked: boolean;
};

export type ProbeRange = { start: number; count: number };

export type BounceFrame = { dt: number; busy: boolean };

export type BounceStep = {
  schedule: BounceSchedule;
  work: ProbeRange | null;
  finished: boolean;
  needsFrame: boolean;
};

// req: light.bounce-update
export const QUIET_MS = 300;
export const FIRST_PER_FRAME = 16;
export const SLOW_FRAME_MS = 50;

export const IDLE_BOUNCE: BounceSchedule = {
  phase: "idle",
  total: 0,
  quiet: 0,
  next: 0,
  perFrame: FIRST_PER_FRAME,
  baked: false,
};

/** Drops any unfinished result: the work starts again once nothing has changed for 300 ms. */
// req: light.bounce-update
export function bounceChanged(total: number): BounceSchedule {
  return { ...IDLE_BOUNCE, phase: "waiting", total };
}

function step(schedule: BounceSchedule, work: ProbeRange | null, finished = false): BounceStep {
  const needsFrame = schedule.phase === "waiting" || schedule.phase === "working";
  return { schedule, work, finished, needsFrame };
}

function wait(schedule: BounceSchedule, dt: number): BounceSchedule {
  const quiet = schedule.quiet + dt;
  return quiet >= QUIET_MS ? { ...schedule, phase: "working", quiet } : { ...schedule, quiet };
}

function slowedDown(schedule: BounceSchedule, dt: number): number {
  return schedule.baked && dt > SLOW_FRAME_MS
    ? Math.max(1, Math.floor(schedule.perFrame / 2))
    : schedule.perFrame;
}

function workOut(schedule: BounceSchedule, dt: number): BounceStep {
  const perFrame = slowedDown(schedule, dt);
  const range = { start: schedule.next, count: Math.min(perFrame, schedule.total - schedule.next) };
  const next = range.start + range.count;
  const finished = next >= schedule.total;
  const phase = finished ? "done" : "working";
  return step({ ...schedule, phase, next, perFrame, baked: true }, range, finished);
}

/** Says which probes to work out in this frame, and whether the finished result replaces the one in use. */
// req: light.bounce-update
export function updateBounce(schedule: BounceSchedule, { dt, busy }: BounceFrame): BounceStep {
  if (busy) {
    return step({ ...schedule, baked: false }, null);
  }
  const ready = schedule.phase === "waiting" ? wait(schedule, dt) : schedule;
  return ready.phase === "working" ? workOut(ready, dt) : step({ ...ready, baked: false }, null);
}
