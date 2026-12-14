export const EXIT = {
  pass: 0,
  fail: 1,
  usage: 2,
  cannotRun: 3,
  pending: 4,
} as const;

export type Outcome = "pass" | "fail" | "cannot-run" | "pending";

export interface Finding {
  /** Short machine-readable rule name, e.g. `id-missing`. */
  rule: string;
  message: string;
  file?: string;
  line?: number;
}

export interface CheckResult {
  check: string;
  outcome: Outcome;
  findings: Finding[];
  /** Extra data a caller (an agent, the tick) can act on. */
  data?: Record<string, unknown>;
}

/** Thrown when a command cannot run at all: missing input, GitHub unreachable, and so on. */
export class CannotRun extends Error {}

export function outcomeOf(findings: Finding[]): Outcome {
  return findings.length === 0 ? "pass" : "fail";
}

export function exitCodeOf(outcome: Outcome): number {
  switch (outcome) {
    case "pass":
      return EXIT.pass;
    case "fail":
      return EXIT.fail;
    case "cannot-run":
      return EXIT.cannotRun;
    case "pending":
      return EXIT.pending;
  }
}

export function formatFinding(f: Finding): string {
  const where = f.file ? `${f.file}${f.line ? `:${f.line}` : ""}: ` : "";
  return `  - ${where}${f.message} [${f.rule}]`;
}

export function formatResult(result: CheckResult): string {
  const label = {
    pass: "PASS",
    fail: "FAIL",
    "cannot-run": "CANNOT RUN",
    pending: "PENDING",
  }[result.outcome];
  const lines = [`factory check ${result.check}: ${label}`];
  for (const f of result.findings) {
    lines.push(formatFinding(f));
  }
  return lines.join("\n");
}
