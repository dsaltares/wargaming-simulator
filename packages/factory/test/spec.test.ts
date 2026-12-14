import { describe, expect, it } from "vitest";
import { checkSpec } from "../src/checks/spec.ts";
import { changeRequirements, parseSpecMarkdown } from "../src/specs.ts";
import { addedDelta, MEASURE_SPEC, requirement, specRepo } from "./helpers.ts";

const rules = (files: Record<string, string>) =>
  checkSpec(specRepo(files)).findings.map((f) => f.rule);

describe("parseSpecMarkdown", () => {
  it("reads requirement and scenario IDs with sections and lines", () => {
    const file = parseSpecMarkdown(
      addedDelta(requirement("a.b", ["a.b#c", "a.b#d"])),
      "x/spec.md",
      "x",
    );
    expect(file.requirements).toHaveLength(1);
    expect(file.requirements[0]).toMatchObject({ id: "a.b", section: "ADDED", line: 5 });
    expect(file.requirements[0]?.scenarios.map((s) => s.id)).toEqual(["a.b#c", "a.b#d"]);
  });

  it("ignores headers inside code fences", () => {
    const file = parseSpecMarkdown("```\n### Requirement: Not real\n```\n", "x/spec.md", "x");
    expect(file.requirements).toHaveLength(0);
  });

  it("reads RENAMED FROM/TO pairs", () => {
    const file = parseSpecMarkdown(
      "## RENAMED Requirements\n- FROM: `### Requirement: [a.b] Old`\n- TO: `### Requirement: [a.b] New`\n",
      "x/spec.md",
      "x",
    );
    expect(file.renames).toEqual([{ from: "a.b", to: "a.b", line: 2 }]);
  });
});

describe("factory check spec", () => {
  it("passes an empty repo", () => {
    expect(rules({})).toEqual([]);
  });

  it("passes valid specs and a valid change", () => {
    expect(
      rules({
        "openspec/specs/measure/spec.md": MEASURE_SPEC,
        "openspec/changes/add-los/proposal.md": "# Proposal\n",
        "openspec/changes/add-los/specs/los/spec.md": addedDelta(
          requirement("los.clear", ["los.clear#open"]),
        ),
      }),
    ).toEqual([]);
  });

  it("[ids.format#missing] fails headers without IDs", () => {
    const delta = addedDelta(
      "### Requirement: No id\nThe system SHALL x.\n\n#### Scenario: No id either\n- **WHEN** a\n- **THEN** b\n",
    );
    const findings = checkSpec(specRepo({ "openspec/changes/c/specs/x/spec.md": delta })).findings;
    expect(findings.map((f) => f.rule)).toEqual(["id-missing", "id-missing"]);
    expect(findings[0]).toMatchObject({ file: "openspec/changes/c/specs/x/spec.md", line: 5 });
  });

  it("[ids.format#malformed] fails malformed IDs", () => {
    expect(
      rules({ "openspec/changes/c/specs/x/spec.md": addedDelta(requirement("Bad", ["Bad#x"])) }),
    ).toContain("id-malformed");
  });

  it("[ids.format#prefix] fails a scenario outside its requirement's prefix", () => {
    expect(
      rules({
        "openspec/changes/c/specs/x/spec.md": addedDelta(requirement("a.b", ["a.other#c"])),
      }),
    ).toEqual(["id-prefix"]);
  });

  it("[ids.unique#living] fails duplicate IDs in the living specs", () => {
    expect(
      rules({
        "openspec/specs/measure/spec.md": MEASURE_SPEC,
        "openspec/specs/other/spec.md": MEASURE_SPEC,
      }),
    ).toContain("id-duplicate");
  });

  it("[ids.unique#added] fails an ADDED requirement whose ID already exists", () => {
    expect(
      rules({
        "openspec/specs/measure/spec.md": MEASURE_SPEC,
        "openspec/changes/c/specs/measure/spec.md": addedDelta(
          requirement("measure.distance", ["measure.distance#new"]),
        ),
      }),
    ).toContain("id-exists");
  });

  it("[ids.unique#in-flight] fails the same new ID in two in-flight changes", () => {
    expect(
      rules({
        "openspec/changes/one/specs/x/spec.md": addedDelta(requirement("a.b", ["a.b#c"])),
        "openspec/changes/two/specs/x/spec.md": addedDelta(requirement("a.b", ["a.b#c"])),
      }),
    ).toEqual(["id-conflict", "id-conflict"]);
  });

  it("[ids.stable#reuse] fails reuse of an ID removed earlier", () => {
    const removed = `## REMOVED Requirements\n\n### Requirement: [old.thing] Old thing\n**Reason**: gone\n**Migration**: none\n`;
    expect(
      rules({
        "openspec/changes/archive/2026-01-01-add-old/specs/old/spec.md": addedDelta(
          requirement("old.thing", ["old.thing#a"]),
        ),
        "openspec/changes/archive/2026-02-01-remove-old/specs/old/spec.md": removed,
        "openspec/changes/new/specs/old/spec.md": addedDelta(
          requirement("old.thing", ["old.thing#a"]),
        ),
      }),
    ).toEqual(["id-reused", "id-reused"]);
  });

  it("fails MODIFIED or REMOVED of an unknown ID", () => {
    const modified = `## MODIFIED Requirements\n\n${requirement("ghost.req", ["ghost.req#a"])}`;
    expect(rules({ "openspec/changes/c/specs/x/spec.md": modified })).toEqual(["id-unknown"]);
  });

  it("[ids.stable#rename] fails a RENAMED that changes the ID", () => {
    expect(
      rules({
        "openspec/specs/measure/spec.md": MEASURE_SPEC,
        "openspec/changes/c/specs/measure/spec.md":
          "## RENAMED Requirements\n- FROM: `### Requirement: [measure.distance] Measure`\n- TO: `### Requirement: [measure.length] Measure`\n",
      }),
    ).toEqual(["rename-id"]);
  });

  it("[spec.clarify#marker] fails while clarification markers remain anywhere in a change", () => {
    const findings = checkSpec(
      specRepo({
        "openspec/changes/c/proposal.md":
          "# Proposal\n\nScale: [NEEDS CLARIFICATION: inches or cm?]\n",
        "openspec/changes/c/specs/x/spec.md": addedDelta(requirement("a.b", ["a.b#c"])),
      }),
    ).findings;
    expect(findings).toEqual([
      expect.objectContaining({
        rule: "needs-clarification",
        file: "openspec/changes/c/proposal.md",
        line: 3,
      }),
    ]);
  });

  it("ignores markers quoted in inline code", () => {
    expect(
      rules({
        "openspec/changes/c/proposal.md": "Write `[NEEDS CLARIFICATION: …]` for open questions.\n",
      }),
    ).toEqual([]);
  });

  it("[spec.clarify#archive] ignores markers and missing IDs in archived changes", () => {
    expect(
      rules({
        "openspec/changes/archive/2026-01-01-x/proposal.md": "[NEEDS CLARIFICATION: old]\n",
        "openspec/changes/archive/2026-01-01-x/specs/x/spec.md": addedDelta(
          "### Requirement: No id\nx\n",
        ),
      }),
    ).toEqual([]);
  });
});

describe("changeRequirements", () => {
  it("lists ADDED and MODIFIED requirements with their scenarios", () => {
    const repo = specRepo({
      "openspec/specs/measure/spec.md": MEASURE_SPEC,
      "openspec/changes/c/specs/measure/spec.md": `## MODIFIED Requirements\n\n${requirement("measure.distance", ["measure.distance#units", "measure.distance#inches"])}\n## ADDED Requirements\n\n${requirement("measure.angle", ["measure.angle#deg"])}`,
    });
    const change = repo.changes[0];
    expect(
      change && changeRequirements(change).map((r) => [r.id, r.scenarios.map((s) => s.id)]),
    ).toEqual([
      ["measure.distance", ["measure.distance#units", "measure.distance#inches"]],
      ["measure.angle", ["measure.angle#deg"]],
    ]);
  });
});
