import type { FactoryConfig } from "../config.ts";
import type { Epic } from "../epic.ts";
import { coverageOf, type TestCase } from "../reports.ts";
import { type CheckResult, type Finding, outcomeOf } from "../result.ts";
import { changeRequirements, findChange, type SpecRepo } from "../specs.ts";

/**
 * The epic gate: every ticket closed and every scenario in the change proved by a passing
 * test. Pending (exit 4) while tickets are still open.
 */
export function checkEpic(
  repo: SpecRepo,
  epic: Epic,
  config: FactoryConfig,
  tests: TestCase[] | undefined,
): CheckResult {
  const change = findChange(repo, epic.change);
  if (!change) {
    return {
      check: "epic",
      outcome: "fail",
      findings: [
        {
          rule: "change-unknown",
          message: `Epic #${epic.issue.number} names change "${epic.change}", which is not in openspec/changes`,
        },
      ],
    };
  }

  const open = epic.tickets.filter((t) => t.state === "open");
  if (open.length > 0) {
    const stuck = open.filter((t) => t.labels.includes(config.labels.needsHuman));
    return {
      check: "epic",
      outcome: "pending",
      findings: open.map((t) => ({
        rule: "ticket-open",
        message: `#${t.number} is still open${t.labels.includes(config.labels.needsHuman) ? " (needs-human)" : ""}: ${t.title}`,
      })),
      data: {
        epic: epic.issue.number,
        change: change.id,
        open: open.map((t) => t.number),
        needsHuman: stuck.map((t) => t.number),
      },
    };
  }

  if (!tests) {
    return {
      check: "epic",
      outcome: "cannot-run",
      findings: [{ rule: "no-reports", message: "No test reports. Run the tests first." }],
    };
  }

  const coverage = coverageOf(tests);
  const findings: Finding[] = [];
  const unproved: string[] = [];
  for (const req of changeRequirements(change)) {
    for (const sc of req.scenarios) {
      if (coverage.passing.has(sc.id)) {
        continue;
      }
      unproved.push(sc.id);
      findings.push({
        rule: "scenario-unproved",
        message: `Scenario "${sc.id}" (${sc.name}) has no passing test`,
      });
    }
  }

  const gaps = epic.tickets.filter((t) => t.labels.includes(config.labels.gap));
  return {
    check: "epic",
    outcome: outcomeOf(findings),
    findings,
    data: {
      epic: epic.issue.number,
      change: change.id,
      unproved,
      gapTickets: gaps.map((t) => t.number),
      archiveCommand: `yarn openspec archive ${change.id} --yes`,
    },
  };
}
