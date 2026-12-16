import { describe, expect, it } from "vitest";
import { gameFileName } from "#/logic/game-file-name.ts";

describe("game file name", () => {
  it("[file.save#name] 9:05 on 16 December 2026 names wargame-2026-12-16-0905.json", () => {
    expect(gameFileName(new Date(2026, 11, 16, 9, 5))).toBe("wargame-2026-12-16-0905.json");
  });

  it("[file.save#name] the hour is on a 24-hour clock and every field is zero-padded", () => {
    expect(gameFileName(new Date(2027, 0, 2, 23, 0))).toBe("wargame-2027-01-02-2300.json");
  });
});
