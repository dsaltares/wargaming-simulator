import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Built by global-setup.ts before these tests run.
const ASSETS = fileURLToPath(new URL("../../../app/dist/assets", import.meta.url));
// Strings only the server's own code holds: the router's unique-index check and its query.
const SERVER_MARKS = ["SQLITE_CONSTRAINT_UNIQUE", "updateTable"];

describe("the built app", () => {
  it("holds none of the server's code, only the router's type", () => {
    const scripts = readdirSync(ASSETS).filter((name) => name.endsWith(".js"));
    expect(scripts.length).toBeGreaterThan(0);

    const marked = scripts.flatMap((name) => {
      const text = readFileSync(join(ASSETS, name), "utf8");
      return SERVER_MARKS.filter((mark) => text.includes(mark)).map((mark) => `${name}: ${mark}`);
    });
    expect(marked).toEqual([]);
  });
});
