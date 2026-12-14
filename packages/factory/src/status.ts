import type { Citation } from "./checks/pr.ts";
import type { Epic } from "./epic.ts";
import { coverageOf, type TestCase } from "./reports.ts";
import {
  changeRequirements,
  mainRequirements,
  type RequirementRef,
  type SpecRepo,
} from "./specs.ts";

export type Level = "defined" | "implemented" | "proved";

export interface RequirementStatus {
  id: string;
  name: string;
  /** `specs` or the in-flight change that adds/modifies it. */
  source: string;
  level: Level;
  scenarios: { id: string; proved: boolean }[];
  citedIn: string[];
}

export interface StatusReport {
  requirements: RequirementStatus[];
  totals: Record<Level, number>;
  testsAvailable: boolean;
  epic?: {
    number: number;
    change: string;
    tickets: {
      number: number;
      title: string;
      state: string;
      labels: string[];
      blockedBy: number[];
    }[];
  };
}

function statusOf(
  req: RequirementRef,
  source: string,
  citations: Citation[],
  passing: Set<string>,
): RequirementStatus {
  const citedIn = [
    ...new Set(citations.filter((c) => c.id === req.id).map((c) => `${c.file}:${c.line}`)),
  ];
  const scenarios = req.scenarios.map((s) => ({ id: s.id, proved: passing.has(s.id) }));
  const proved = scenarios.length > 0 && scenarios.every((s) => s.proved);
  let level: Level = "defined";
  if (proved) {
    level = "proved";
  } else if (citedIn.length > 0) {
    level = "implemented";
  }
  return { id: req.id, name: req.name, source, level, scenarios, citedIn };
}

export function buildStatus(
  repo: SpecRepo,
  citations: Citation[],
  tests: TestCase[] | undefined,
  epic?: Epic,
): StatusReport {
  const passing = tests ? coverageOf(tests).passing : new Set<string>();
  const byId = new Map<string, RequirementStatus>();
  for (const req of mainRequirements(repo)) {
    byId.set(req.id, statusOf(req, "specs", citations, passing));
  }
  // In-flight changes override the living spec for the requirements they modify.
  for (const change of repo.changes) {
    for (const req of changeRequirements(change)) {
      byId.set(req.id, statusOf(req, change.id, citations, passing));
    }
  }
  const requirements = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  const totals: Record<Level, number> = { defined: 0, implemented: 0, proved: 0 };
  for (const r of requirements) {
    totals[r.level]++;
  }

  return {
    requirements,
    totals,
    testsAvailable: tests !== undefined,
    epic: epic && {
      number: epic.issue.number,
      change: epic.change,
      tickets: epic.tickets.map((t) => ({
        number: t.number,
        title: t.title,
        state: t.state,
        labels: t.labels,
        blockedBy: t.blockedBy.filter((b) => b.state === "open").map((b) => b.number),
      })),
    },
  };
}

const MARK: Record<Level, string> = { defined: "○", implemented: "◐", proved: "●" };

function requirementLine(r: RequirementStatus): string {
  const proved = r.scenarios.filter((s) => s.proved).length;
  const source = r.source === "specs" ? "" : `(${r.source})`;
  return `${MARK[r.level]} ${r.id.padEnd(32)} ${r.level.padEnd(11)} ${proved}/${r.scenarios.length} scenarios  ${source}`;
}

function epicLines(epic: NonNullable<StatusReport["epic"]>): string[] {
  return [
    "",
    `Epic #${epic.number} (${epic.change})`,
    ...epic.tickets.map((t) => {
      const blocked = t.blockedBy.length
        ? ` blocked by ${t.blockedBy.map((n) => `#${n}`).join(", ")}`
        : "";
      const labels = t.labels.length ? ` [${t.labels.join(", ")}]` : "";
      const done = t.state === "closed" ? "✓" : "·";
      return `  ${done} #${t.number} ${t.title}${labels}${blocked}`;
    }),
  ];
}

export function formatStatus(report: StatusReport): string {
  const { totals } = report;
  return [
    ...(report.requirements.length === 0 ? ["No requirements yet."] : []),
    ...report.requirements.map(requirementLine),
    "",
    `${totals.proved} proved, ${totals.implemented} implemented, ${totals.defined} defined`,
    ...(report.testsAvailable
      ? []
      : ["No test reports found; run `yarn test` to see what is proved."]),
    ...(report.epic ? epicLines(report.epic) : []),
  ].join("\n");
}
