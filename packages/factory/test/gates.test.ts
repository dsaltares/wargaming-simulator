import { describe, expect, it } from "vitest";
import { checkEpic } from "../src/checks/epic.ts";
import { checkPr, type PrInput } from "../src/checks/pr.ts";
import { checkTickets } from "../src/checks/tickets.ts";
import { findCycle } from "../src/epic.ts";
import { parseReport } from "../src/reports.ts";
import { closingIssues, parseTicket, slugify, ticketFromBranch } from "../src/tickets.ts";
import {
  addedDelta,
  config,
  epic,
  issue,
  MEASURE_SPEC,
  requirement,
  specRepo,
  testCase,
  ticket,
} from "./helpers.ts";

const repo = specRepo({
  "openspec/specs/measure/spec.md": MEASURE_SPEC,
  "openspec/changes/add-los/specs/los/spec.md": addedDelta(
    `${requirement("los.clear", ["los.clear#open", "los.clear#edge"])}\n${requirement("los.blocked", ["los.blocked#wall"])}`,
  ),
});

const rulesOf = (r: { findings: { rule: string }[] }) => r.findings.map((f) => f.rule);

describe("ticket fields", () => {
  it("parses the structured lines and acceptance criteria", () => {
    expect(
      parseTicket(
        "Change: `add-los`\n**Implements:** los.clear\nScenarios: los.clear#open, los.clear#edge\n\n## Acceptance criteria\n- [ ] one\n- [x] two\n<!-- hint -->\n\n## Notes\n- not this\n",
      ),
    ).toEqual({
      change: "add-los",
      implements: ["los.clear"],
      scenarios: ["los.clear#open", "los.clear#edge"],
      acceptanceCriteria: ["one", "two"],
    });
  });

  it("finds the tickets a PR closes", () => {
    expect(closingIssues("Closes #12\nfixes: #3 and resolves #12")).toEqual([12, 3]);
  });

  it("reads the ticket from a branch name", () => {
    expect(ticketFromBranch("ticket/42-measure", "ticket/")).toBe(42);
    expect(ticketFromBranch("main", "ticket/")).toBeUndefined();
    expect(slugify("Measure straight-line distance!")).toBe("measure-straight-line-distance");
  });
});

describe("factory check tickets", () => {
  const good = [
    ticket(2, { implements: ["los.clear"], scenarios: ["los.clear#open", "los.clear#edge"] }),
    ticket(
      3,
      { implements: ["los.blocked"], scenarios: ["los.blocked#wall"] },
      { blockedBy: [issue(2)] },
    ),
  ];

  it("[gate.tickets#pass] passes when every scenario is on exactly one ticket", () => {
    expect(rulesOf(checkTickets(repo, epic("add-los", good), config))).toEqual([]);
  });

  it("[gate.tickets#coverage] fails unassigned and shared scenarios", () => {
    const tickets = [
      ticket(2, { implements: ["los.clear"], scenarios: ["los.clear#open"] }),
      ticket(3, {
        implements: ["los.clear", "los.blocked"],
        scenarios: ["los.clear#open", "los.blocked#wall"],
      }),
    ];
    expect(rulesOf(checkTickets(repo, epic("add-los", tickets), config))).toEqual([
      "scenario-shared",
      "scenario-unassigned",
    ]);
  });

  it("[gate.tickets#fields] fails tickets missing fields or citing IDs outside the change", () => {
    const tickets = [
      ...good,
      ticket(4, { implements: ["measure.distance"], scenarios: ["los.clear#nope"], criteria: [] }),
    ];
    expect(rulesOf(checkTickets(repo, epic("add-los", tickets), config))).toEqual([
      "ticket-acceptance",
      "ticket-id-unknown",
      "ticket-id-unknown",
    ]);
  });

  it("fails a scenario whose requirement isn't under Implements", () => {
    const tickets = [
      ticket(2, {
        implements: ["los.blocked"],
        scenarios: ["los.clear#open", "los.clear#edge", "los.blocked#wall"],
      }),
    ];
    expect(rulesOf(checkTickets(repo, epic("add-los", tickets), config))).toEqual([
      "ticket-id-prefix",
      "ticket-id-prefix",
    ]);
  });

  it("[gate.tickets#cycle] fails a dependency cycle", () => {
    const a = ticket(
      2,
      { implements: ["los.clear"], scenarios: ["los.clear#open", "los.clear#edge"] },
      { blockedBy: [issue(3)] },
    );
    const b = ticket(
      3,
      { implements: ["los.blocked"], scenarios: ["los.blocked#wall"] },
      { blockedBy: [issue(2)] },
    );
    expect(findCycle([a, b])).toEqual([2, 3, 2]);
    expect(rulesOf(checkTickets(repo, epic("add-los", [a, b]), config))).toEqual([
      "dependency-cycle",
    ]);
  });

  it("fails an epic naming an unknown change", () => {
    expect(rulesOf(checkTickets(repo, epic("nope", good), config))).toEqual(["change-unknown"]);
  });
});

describe("factory check pr", () => {
  const base: PrInput = {
    subject: "PR #9",
    files: ["packages/app/src/los.ts"],
    ticket: {
      number: 2,
      fields: parseTicket("Implements: los.clear\nScenarios: los.clear#open, los.clear#edge"),
    },
    tests: [
      testCase("[los.clear#open] sees through open ground"),
      testCase("[los.clear#edge] sees along an edge"),
      testCase("[measure.distance#units] shows 10 cm"),
    ],
    citations: [{ id: "los.clear", file: "packages/app/src/los.ts", line: 3 }],
  };

  it("[gate.pr-trace#pass] passes when every ticket scenario has a passing test", () => {
    const result = checkPr(repo, config, base);
    expect(rulesOf(result)).toEqual([]);
    expect(result.data?.humanMerge).toBe(false);
  });

  it("[gate.pr-trace#untested] fails an untested or failing scenario", () => {
    const result = checkPr(repo, config, {
      ...base,
      tests: [testCase("[los.clear#open] sees", "failed"), testCase("[measure.distance#units] a")],
    });
    expect(result.findings.map((f) => f.message)).toEqual([
      'Scenario "los.clear#open" (ticket #2) has tests, but none passed',
      'Scenario "los.clear#edge" (ticket #2) has no test whose name starts with [los.clear#edge]',
    ]);
  });

  it("[gate.pr-trace#unknown] fails citations of IDs that exist nowhere", () => {
    const result = checkPr(repo, config, {
      ...base,
      citations: [{ id: "los.ghost", file: "a.ts", line: 1 }],
      tests: [...(base.tests ?? []), testCase("[los.ghost#x] haunts")],
    });
    expect(rulesOf(result)).toEqual(["citation-unknown", "citation-unknown"]);
  });

  it("[gate.pr-living#lost] fails when a living scenario has no passing test", () => {
    const result = checkPr(repo, config, {
      ...base,
      tests: (base.tests ?? []).filter((t) => !t.ids.includes("measure.distance#units")),
    });
    expect(result.findings).toEqual([
      expect.objectContaining({
        rule: "living-unproved",
        message: expect.stringContaining('"measure.distance#units"'),
      }),
    ]);
  });

  it("[gate.pr-living#changing] spares requirements an in-flight change modifies", () => {
    const changing = specRepo({
      "openspec/specs/measure/spec.md": MEASURE_SPEC,
      "openspec/changes/rework-measure/specs/measure/spec.md": `# Spec Delta

## MODIFIED Requirements

${requirement("measure.distance", ["measure.distance#inches"])}`,
    });
    const result = checkPr(changing, config, {
      subject: "PR #11",
      files: ["packages/app/src/measure.ts"],
      ticket: {
        number: 4,
        fields: parseTicket("Implements: measure.distance\nScenarios: measure.distance#inches"),
      },
      tests: [testCase("[measure.distance#inches] shows 4 in")],
      citations: [],
    });
    expect(rulesOf(result)).toEqual([]);
  });

  it("[gate.pr-human#protected] requires a human merge for protected paths", () => {
    const result = checkPr(repo, config, { ...base, files: [".github/workflows/ci.yml"] });
    expect(rulesOf(result)).toEqual(["protected-paths"]);
    expect(result.data?.humanMerge).toBe(true);
  });

  it("[gate.pr-human#drift] forbids implementation PRs from editing openspec/", () => {
    expect(
      rulesOf(checkPr(repo, config, { ...base, files: ["openspec/specs/los/spec.md"] })),
    ).toEqual(["spec-drift"]);
  });

  it("[gate.pr-human#spec-pr] sends spec PRs to a human", () => {
    const result = checkPr(repo, config, {
      subject: "PR #10",
      files: ["openspec/changes/add-los/proposal.md"],
      citations: [],
    });
    expect(rulesOf(result)).toEqual(["spec-pr"]);
    expect(result.data?.humanMerge).toBe(true);
  });

  it("[gate.pr-human#no-ticket] fails a PR that closes no ticket", () => {
    expect(rulesOf(checkPr(repo, config, { ...base, ticket: undefined }))).toEqual(["no-ticket"]);
  });
});

describe("factory check epic", () => {
  const tickets = [
    ticket(
      2,
      { implements: ["los.clear"], scenarios: ["los.clear#open", "los.clear#edge"] },
      { state: "closed" },
    ),
    ticket(
      3,
      { implements: ["los.blocked"], scenarios: ["los.blocked#wall"] },
      { state: "closed" },
    ),
  ];
  const allTests = [
    testCase("[los.clear#open] a"),
    testCase("[los.clear#edge] b"),
    testCase("[los.blocked#wall] c"),
  ];

  it("[gate.epic#pending] is pending while tickets are open", () => {
    const open = [
      ...tickets.slice(0, 1),
      { ...tickets[1], state: "open" } as (typeof tickets)[number],
    ];
    expect(checkEpic(repo, epic("add-los", open), config, allTests).outcome).toBe("pending");
  });

  it("[gate.epic#pass] passes when every scenario of the change is proved", () => {
    expect(checkEpic(repo, epic("add-los", tickets), config, allTests).outcome).toBe("pass");
  });

  it("[gate.epic#unproved] fails and lists unproved scenarios", () => {
    const result = checkEpic(repo, epic("add-los", tickets), config, allTests.slice(0, 2));
    expect(result.outcome).toBe("fail");
    expect(result.data?.unproved).toEqual(["los.blocked#wall"]);
  });

  it("cannot run without test reports", () => {
    expect(checkEpic(repo, epic("add-los", tickets), config, undefined).outcome).toBe("cannot-run");
  });
});

describe("test reports", () => {
  it("[trace.tests#report] reads jest-compatible JSON as written by vitest", () => {
    const cases = parseReport({
      testResults: [
        {
          name: "/x/a.test.ts",
          assertionResults: [
            { title: "[a.b#c] works", fullName: "suite [a.b#c] works", status: "passed" },
            { title: "plain", fullName: "suite plain", status: "failed" },
          ],
        },
      ],
    });
    expect(cases.map((c) => [c.ids, c.status])).toEqual([
      [["a.b#c"], "passed"],
      [[], "failed"],
    ]);
  });

  it("rejects other JSON", () => {
    expect(() => parseReport({ hello: 1 })).toThrow(/jest-compatible/);
  });
});
