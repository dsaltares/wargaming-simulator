import { readFileSync, statSync } from "node:fs";
import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { troopBase } from "#/logic/triumph/troops.ts";

const TRIUMPH_DIR = new URL("../../../public/triumph/", import.meta.url);
const MAX_ART_BYTES = 1_500_000;
const PROPORTION_TOLERANCE = 0.03;
const VP8X_ALPHA = 0x10;

type WebpHeader = { width: number; height: number; alpha: boolean };

function readWebpHeader(bytes: Buffer): WebpHeader {
  expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
  expect(bytes.toString("ascii", 8, 16)).toBe("WEBPVP8X");
  return {
    alpha: (bytes.readUInt8(20) & VP8X_ALPHA) !== 0,
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  };
}

const ART_FILES = TROOP_TYPE_IDS.flatMap((type) => [
  { type, file: `${type}.webp` },
  { type, file: `${type}-general.webp` },
]);

describe("the troop art files", () => {
  it("[troop.art-files#complete] ships 52 transparent WebPs in their base's proportions, at most 1.5 MB", () => {
    expect(ART_FILES).toHaveLength(52);
    let total = 0;
    for (const { type, file } of ART_FILES) {
      const url = new URL(file, TRIUMPH_DIR);
      const header = readWebpHeader(readFileSync(url));
      const base = troopBase(type);
      const ratio = header.width / header.height / (base.width / base.depth);
      expect(header.alpha, `${file} keeps its transparency`).toBe(true);
      expect(Math.abs(ratio - 1), `${file} proportions`).toBeLessThanOrEqual(PROPORTION_TOLERANCE);
      total += statSync(url).size;
    }
    expect(total).toBeLessThanOrEqual(MAX_ART_BYTES);
  });

  it("[troop.art-files#complete] holds the copyright line, the MIT grant and the mod's repository", () => {
    const licence = readFileSync(new URL("LICENSE.md", TRIUMPH_DIR), "utf8");
    expect(licence).toContain("Copyright (c) 2020 Leberecht Reinhold");
    expect(licence).toContain("Permission is hereby granted, free of charge");
    expect(licence).toContain("https://github.com/ArkeinGuardia/Triumph_TTS");
  });
});
