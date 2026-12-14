import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DEFAULT_CONFIG, type FactoryConfig } from "../src/config.ts";
import type { Epic, Ticket } from "../src/epic.ts";
import type { Issue, PullRequest } from "../src/github.ts";
import { testNameIds } from "../src/ids.ts";
import type { TestCase } from "../src/reports.ts";
import { loadSpecRepo, type SpecRepo } from "../src/specs.ts";
import { parseTicket } from "../src/tickets.ts";

/** Writes `files` (repo-relative path → content) into a fresh temp repo and parses it. */
export function specRepo(files: Record<string, string>): SpecRepo {
  const root = mkdtempSync(join(tmpdir(), "factory-test-"));
  for (const [path, content] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return loadSpecRepo(root);
}

export const MEASURE_SPEC = `# measure Specification

## Purpose
Lets players measure distances on the table between two points they pick.

## Requirements

### Requirement: [measure.distance] Measure straight-line distance
The system SHALL show the straight-line distance between two points.

#### Scenario: [measure.distance#units] Game system units
- **WHEN** the player picks two points 10 cm apart
- **THEN** the tool shows 10 cm
`;

export function addedDelta(requirements: string): string {
  return `# Spec Delta

## ADDED Requirements

${requirements}`;
}

export function requirement(id: string, scenarios: string[], name = "Something"): string {
  return `### Requirement: [${id}] ${name}
The system SHALL do something.

${scenarios
  .map(
    (s) => `#### Scenario: [${s}] A case
- **WHEN** a thing happens
- **THEN** another thing happens
`,
  )
  .join("\n")}`;
}

export const config: FactoryConfig = DEFAULT_CONFIG;

export function issue(number: number, overrides: Partial<Issue> = {}): Issue {
  return {
    number,
    title: `Issue ${number}`,
    body: "",
    state: "open",
    stateReason: null,
    labels: [],
    ...overrides,
  };
}

export function ticket(
  number: number,
  fields: { implements: string[]; scenarios: string[]; criteria?: string[] },
  overrides: Partial<Issue> & { blockedBy?: Issue[] } = {},
): Ticket {
  const { blockedBy = [], ...rest } = overrides;
  const body = `Epic: #1
Implements: ${fields.implements.join(", ")}
Scenarios: ${fields.scenarios.join(", ")}

## Acceptance criteria
${(fields.criteria ?? ["It works"]).map((c) => `- [ ] ${c}`).join("\n")}
`;
  const base = issue(number, { body, labels: ["ticket"], ...rest });
  return { ...base, fields: parseTicket(base.body), blockedBy };
}

export function epic(change: string, tickets: Ticket[], labels = ["epic", "ready"]): Epic {
  return { issue: issue(1, { body: `Change: ${change}`, labels }), change, tickets };
}

export function testCase(title: string, status = "passed"): TestCase {
  return { title, fullName: title, status, file: "x.test.ts", ids: testNameIds(title) };
}

export function pr(number: number, overrides: Partial<PullRequest> = {}): PullRequest {
  return {
    number,
    title: `PR ${number}`,
    body: "",
    state: "open",
    headRefName: `feature-${number}`,
    headSha: `sha${number}`,
    labels: [],
    commits: 1,
    reviews: [],
    ...overrides,
  };
}
