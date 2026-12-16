import { describe, expect, it } from "vitest";
import { cryptoRandom } from "#/shell/random.ts";

describe("cryptoRandom", () => {
  it("yields unsigned 32-bit integers across refills of its buffer", () => {
    const next = cryptoRandom();
    const values = Array.from({ length: 200 }, next);
    for (const value of values) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(4294967295);
    }
    expect(new Set(values).size).toBeGreaterThan(190);
  });

  it("spreads draws over the whole 32-bit range", () => {
    const next = cryptoRandom();
    const values = Array.from({ length: 1000 }, next);
    const upperHalf = values.filter((value) => value >= 2 ** 31).length;
    expect(upperHalf).toBeGreaterThan(400);
    expect(upperHalf).toBeLessThan(600);
  });
});
