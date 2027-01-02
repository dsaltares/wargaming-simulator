import type { RandomSource } from "@wargaming/core/dice-draw.ts";

const BATCH = 64;

// req: dice.draw
export function cryptoRandom(): RandomSource {
  const buffer = new Uint32Array(BATCH);
  let position = BATCH;
  return () => {
    if (position === BATCH) {
      crypto.getRandomValues(buffer);
      position = 0;
    }
    const value = buffer[position] ?? 0;
    position += 1;
    return value;
  };
}
