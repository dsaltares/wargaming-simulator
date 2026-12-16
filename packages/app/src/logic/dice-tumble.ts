import type { Vec3 } from "./camera.ts";
import type { DiePose } from "./dice-tray.ts";
import { southRimOffset } from "./dice-tray.ts";
import { axisAngle, multiply } from "./quaternion.ts";

// req: dice.tumble
export const TUMBLE_MS = 1200;
const LOWEST_START = 60;
const START_HEIGHT_RANGE = 30;
const X_SPREAD = 60;
const FEWEST_TURNS = 2;
const TURN_CHOICES = 3;
const FALL_END = 0.4;
const FIRST_BOUNCE_END = 0.8;
const FIRST_BOUNCE = 0.25;
const SECOND_BOUNCE = 0.08;

type Throw = { start: Vec3; axis: Vec3; turns: number };

function splitmix32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let z = Math.imul(state ^ (state >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    z ^= z >>> 16;
    return (z >>> 0) / 2 ** 32;
  };
}

function unitAxis(next: () => number): Vec3 {
  const z = 2 * next() - 1;
  const angle = 2 * Math.PI * next();
  const r = Math.sqrt(1 - z * z);
  return { x: r * Math.cos(angle), y: r * Math.sin(angle), z };
}

function throwOf(seed: number, i: number, rest: DiePose): Throw {
  const next = splitmix32((seed ^ Math.imul(i, 0x9e3779b9)) >>> 0);
  const start = {
    x: rest.position.x + X_SPREAD * (2 * next() - 1),
    y: rest.position.y - southRimOffset(i),
    z: rest.position.z + LOWEST_START + START_HEIGHT_RANGE * next(),
  };
  return { start, axis: unitAxis(next), turns: FEWEST_TURNS + Math.floor(TURN_CHOICES * next()) };
}

/** Height above rest, as a fraction of the start height: a fall, then two decaying bounces. */
function bounce(t: number): number {
  if (t < FALL_END) {
    return 1 - (t / FALL_END) ** 2;
  }
  if (t < FIRST_BOUNCE_END) {
    const u = (t - FALL_END) / (FIRST_BOUNCE_END - FALL_END);
    return FIRST_BOUNCE * 4 * u * (1 - u);
  }
  const u = (t - FIRST_BOUNCE_END) / (1 - FIRST_BOUNCE_END);
  return SECOND_BOUNCE * 4 * u * (1 - u);
}

// req: dice.tumble
export function tumblePose(seed: number, i: number, rest: DiePose, ms: number): DiePose {
  if (ms >= TUMBLE_MS) {
    return rest;
  }
  const t = Math.max(0, ms) / TUMBLE_MS;
  const remaining = (1 - t) ** 3;
  const { start, axis, turns } = throwOf(seed, i, rest);
  const { position } = rest;
  return {
    position: {
      x: position.x + (start.x - position.x) * remaining,
      y: position.y + (start.y - position.y) * remaining,
      z: position.z + (start.z - position.z) * bounce(t),
    },
    rotation: multiply(rest.rotation, axisAngle(axis, turns * 2 * Math.PI * remaining)),
  };
}
