import type { Base } from "../src/model/base.ts";

export function oval(width: number, depth: number): Base {
  return { shape: "oval", width, depth };
}

export function round(diameter: number): Base {
  return { shape: "round", diameter };
}

/** mulberry32: a small seeded generator, so every run checks the same pairs. */
export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

export function randomBase(random: () => number): Base {
  const kind = randomInt(random, 0, 2);
  const size = () => randomInt(random, 1, 300);
  if (kind === 0) {
    return { shape: "rect", width: size(), depth: size() };
  }
  return kind === 1 ? round(size()) : oval(size(), size());
}
