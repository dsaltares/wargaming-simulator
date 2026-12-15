import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { type FactoryConfig, matchesAny } from "../config.ts";
import { citationsIn } from "../ids.ts";
import { coverageOf, type TestCase } from "../reports.ts";
import { type CheckResult, type Finding, outcomeOf } from "../result.ts";
import { changingRequirements, knownIds, mainRequirements, type SpecRepo } from "../specs.ts";
import type { TicketFields } from "../tickets.ts";

export interface Citation {
  id: string;
  file: string;
  line: number;
}

export interface PrInput {
  /** What is being checked, for messages: `PR #12` or `branch ticket/12-x`. */
  subject: string;
  files: string[];
  /** The ticket the PR closes, when it closes one. */
  ticket?: { number: number; fields: TicketFields };
  /** Test results; undefined when there are no reports. */
  tests?: TestCase[];
  citations: Citation[];
}

/** `req:` citations in tracked files outside the ignored paths. */
export function scanCitations(root: string, config: FactoryConfig): Citation[] {
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
    },
  )
    .split("\0")
    .filter((f) => f && !matchesAny(f, config.traceability.ignore));
  const out: Citation[] = [];
  for (const file of files) {
    const full = join(root, file);
    let text: string;
    try {
      if (statSync(full).size > 1_000_000) {
        continue;
      }
      text = readFileSync(full, "utf8");
    } catch {
      continue; // deleted in the working tree
    }
    if (text.includes("\0")) {
      continue;
    }
    text.split(/\r?\n/).forEach((line, i) => {
      for (const id of citationsIn(line)) {
        out.push({ id, file, line: i + 1 });
      }
    });
  }
  return out;
}

/** Which PRs a human must merge, and which a PR may touch at all. */
function scope(
  config: FactoryConfig,
  input: PrInput,
): { findings: Finding[]; humanMerge: boolean } {
  const touchedProtected = input.files.filter((f) => matchesAny(f, config.protectedPaths));
  const touchedSpecs = input.files.filter((f) => matchesAny(f, config.specPaths));
  const findings: Finding[] = [];
  if (touchedProtected.length > 0) {
    findings.push({
      rule: "protected-paths",
      message: `Touches protected paths, so a human must merge it: ${touchedProtected.join(", ")}`,
    });
  }
  const isSpecPr = !input.ticket && touchedSpecs.length > 0;
  if (input.ticket && touchedSpecs.length > 0) {
    findings.push({
      rule: "spec-drift",
      message: `Implementation PRs may not edit openspec/ (${touchedSpecs.join(", ")}). Escalate a wrong spec instead.`,
    });
  } else if (isSpecPr) {
    findings.push({
      rule: "spec-pr",
      message: "Spec PR (a change or an archive): a human reviews and merges it",
    });
  } else if (!input.ticket && touchedProtected.length === 0) {
    findings.push({
      rule: "no-ticket",
      message: `${input.subject} closes no ticket; add "Closes #<issue>" to the PR body`,
    });
  }
  return { findings, humanMerge: touchedProtected.length > 0 || isSpecPr };
}

/** Code and tests cite only IDs that exist. */
function citations(input: PrInput, known: Set<string>): Finding[] {
  const inCode = input.citations
    .filter((c) => !known.has(c.id))
    .map((c) => ({
      file: c.file,
      line: c.line,
      rule: "citation-unknown",
      message: `Cites "${c.id}", which is in no spec or in-flight change`,
    }));
  const inTests = (input.tests ?? []).flatMap((t) =>
    t.ids
      .filter((id) => !known.has(id))
      .map((id) => ({
        file: t.file,
        rule: "citation-unknown",
        message: `Test "${t.fullName}" carries "${id}", which is in no spec or in-flight change`,
      })),
  );
  return [...inCode, ...inTests];
}

/** Every scenario on the ticket has a passing test carrying its ID. */
function untested(input: PrInput): { findings: Finding[]; missing: string[] } {
  if (!(input.tests && input.ticket)) {
    return { findings: [], missing: [] };
  }
  const coverage = coverageOf(input.tests);
  const ticket = input.ticket.number;
  const missing = input.ticket.fields.scenarios.filter((id) => !coverage.passing.has(id));
  const findings = missing.map((id) => ({
    rule: "scenario-untested",
    message: coverage.failing.has(id)
      ? `Scenario "${id}" (ticket #${ticket}) has tests, but none passed`
      : `Scenario "${id}" (ticket #${ticket}) has no test whose name starts with [${id}]`,
  }));
  return { findings, missing };
}

// req: gate.pr-living
function livingUnproved(repo: SpecRepo, tests: TestCase[] | undefined): Finding[] {
  if (!tests) {
    return [];
  }
  const { passing } = coverageOf(tests);
  const changing = changingRequirements(repo);
  return mainRequirements(repo)
    .filter((req) => !changing.has(req.id))
    .flatMap((req) => req.scenarios)
    .filter((sc) => !passing.has(sc.id))
    .map((sc) => ({
      rule: "living-unproved",
      message: `Living scenario "${sc.id}" (${sc.name}) has no passing test: the test that proved it was removed, renamed or fails`,
    }));
}

export function checkPr(repo: SpecRepo, config: FactoryConfig, input: PrInput): CheckResult {
  const paths = scope(config, input);
  const tests = untested(input);
  const findings = [
    ...paths.findings,
    ...citations(input, knownIds(repo)),
    ...tests.findings,
    ...livingUnproved(repo, input.tests),
  ];
  return {
    check: "pr",
    outcome: outcomeOf(findings),
    findings,
    data: {
      subject: input.subject,
      ticket: input.ticket?.number ?? null,
      humanMerge: paths.humanMerge,
      protectedFiles: input.files.filter((f) => matchesAny(f, config.protectedPaths)),
      untestedScenarios: tests.missing,
    },
  };
}
