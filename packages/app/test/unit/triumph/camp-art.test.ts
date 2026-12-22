import { readdirSync, readFileSync, statSync } from "node:fs";
import { CAMP_KIND_IDS } from "@wargaming/core/triumph/camp.ts";
import { describe, expect, it } from "vitest";
import { readWebpHeader } from "./webp-header.ts";

const TRIUMPH_DIR = new URL("../../../public/triumph/", import.meta.url);
const CAMPS_DIR = new URL("camps/", TRIUMPH_DIR);
const MAX_ART_BYTES = 200_000;
const SQUARE_TOLERANCE = 0.01;

describe("the camp art files", () => {
  it("[camp.art-files#complete] holds exactly the four camps' square, transparent WebPs, at most 200 kB", () => {
    const files = CAMP_KIND_IDS.map((kind) => `${kind}.webp`);
    expect(readdirSync(CAMPS_DIR).sort()).toEqual([...files].sort());
    let total = 0;
    for (const file of files) {
      const url = new URL(file, CAMPS_DIR);
      const header = readWebpHeader(readFileSync(url));
      expect(header.alpha, `${file} keeps its transparency`).toBe(true);
      expect(Math.abs(header.width / header.height - 1), `${file} is square`).toBeLessThanOrEqual(
        SQUARE_TOLERANCE,
      );
      total += statSync(url).size;
    }
    expect(total).toBeLessThanOrEqual(MAX_ART_BYTES);
  });

  it("[camp.art-files#complete] names camps/ in the licence", () => {
    expect(readFileSync(new URL("LICENSE.md", TRIUMPH_DIR), "utf8")).toContain("camps/");
  });
});
