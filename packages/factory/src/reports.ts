import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { testNameIds } from "./ids.ts";
import { CannotRun } from "./result.ts";

// Test reports are jest-compatible JSON, the format vitest writes with `--reporter=json`
// and jest writes with `--json`. Every package's test script writes one into the reports
// folder; the product may use any runner that can produce this format.

export interface TestCase {
  title: string;
  fullName: string;
  status: string;
  file: string;
  ids: string[];
}

interface JestAssertion {
  title?: string;
  fullName?: string;
  status?: string;
}

interface JestReport {
  testResults?: { name?: string; assertionResults?: JestAssertion[] }[];
}

export function parseReport(json: unknown): TestCase[] {
  const report = json as JestReport;
  if (!report || !Array.isArray(report.testResults)) {
    throw new Error("not a jest-compatible JSON report (no testResults array)");
  }
  const cases: TestCase[] = [];
  for (const file of report.testResults) {
    for (const a of file.assertionResults ?? []) {
      const title = a.title ?? "";
      cases.push({
        title,
        fullName: a.fullName ?? title,
        status: a.status ?? "unknown",
        file: file.name ?? "",
        ids: testNameIds(title),
      });
    }
  }
  return cases;
}

export function readReports(root: string, folder: string): TestCase[] {
  const dir = join(root, folder);
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")) : [];
  if (files.length === 0) {
    throw new CannotRun(`No test reports in ${folder}/. Run the tests first (\`yarn test\`).`);
  }
  return files.sort().flatMap((f) => {
    try {
      return parseReport(JSON.parse(readFileSync(join(dir, f), "utf8")));
    } catch (error) {
      throw new CannotRun(`${folder}/${f}: ${(error as Error).message}`, { cause: error });
    }
  });
}

export interface Coverage {
  /** IDs carried by at least one passing test. */
  passing: Set<string>;
  /** IDs carried by a failing test (and no passing one). */
  failing: Set<string>;
  /** Every ID any test carries. */
  cited: Set<string>;
}

export function coverageOf(cases: TestCase[]): Coverage {
  const passing = new Set<string>();
  const seen = new Set<string>();
  for (const c of cases) {
    for (const id of c.ids) {
      seen.add(id);
      if (c.status === "passed") {
        passing.add(id);
      }
    }
  }
  const failing = new Set([...seen].filter((id) => !passing.has(id)));
  return { passing, failing, cited: seen };
}
