import { describe, expect, it } from "vitest";
import { architectureLength, MAX_ARCHITECTURE_LINES } from "#/checks/architecture.ts";
import { specRepo } from "./helpers.ts";

const findings = (files: Record<string, string>) => architectureLength(specRepo(files).root);

describe("architectureLength", () => {
  it("passes a repo without an architecture file", () => {
    expect(findings({})).toEqual([]);
  });

  it("passes a file at the limit", () => {
    expect(findings({ "docs/architecture.md": "line\n".repeat(MAX_ARCHITECTURE_LINES) })).toEqual(
      [],
    );
  });

  it("fails a file one line over the limit", () => {
    expect(
      findings({ "docs/architecture.md": "line\n".repeat(MAX_ARCHITECTURE_LINES + 1) }),
    ).toMatchObject([{ rule: "architecture-too-long", file: "docs/architecture.md" }]);
  });
});
