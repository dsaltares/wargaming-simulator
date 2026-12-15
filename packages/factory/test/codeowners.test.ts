import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";

const root = new URL("../../../", import.meta.url).pathname;

describe("CODEOWNERS", () => {
  it("owns every protected path and spec path, so GitHub requires a human for them", () => {
    const config = loadConfig(root);
    const owned = readFileSync(`${root}.github/CODEOWNERS`, "utf8")
      .split("\n")
      .filter((line) => line.trim() && !line.startsWith("#"))
      .map((line) => line.split(/\s+/)[0]?.replace(/^\//, ""));
    expect(owned.sort()).toEqual([...config.protectedPaths, ...config.specPaths].sort());
  });
});
