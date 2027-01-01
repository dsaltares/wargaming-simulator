import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type CoverageMap,
  type CoverageMapData,
  createCoverageMap,
} from "@vitest/istanbul-lib-coverage";
import type { FactoryConfig } from "#/config.ts";
import { CannotRun, type CheckResult, type Finding, outcomeOf } from "#/result.ts";

const METRICS = ["lines", "functions", "branches"] as const;
type Metric = (typeof METRICS)[number];

/** Reads the istanbul JSON each test run writes to its own folder, `<reports>/<run>/`. */
export function loadCoverage(root: string, reports: string): CoverageMapData[] {
  const dir = join(root, reports);
  const files = existsSync(dir) ? globSync("*/coverage-final.json", { cwd: dir }).sort() : [];
  if (files.length === 0) {
    throw new CannotRun(`No coverage in ${reports}/. Run the tests first (\`yarn test\`).`);
  }
  return files.map((file) => JSON.parse(readFileSync(join(dir, file), "utf8")));
}

/** Code is covered when any test run reached it; each folder must meet the thresholds itself. */
export function checkCoverage(
  runs: readonly CoverageMapData[],
  { folders, thresholds }: FactoryConfig["tests"]["coverage"],
): CheckResult {
  const all = createCoverageMap({});
  for (const run of runs) {
    all.merge(run);
  }
  const measured = folders.map((folder) => ({ folder, map: within(all, folder) }));
  const findings = measured.flatMap(({ folder, map }) =>
    map.files().length === 0
      ? [{ rule: "coverage-missing", message: `No test run measured ${folder}.` }]
      : METRICS.flatMap((metric) => tooLow(folder, map, metric, thresholds[metric])),
  );
  const data = Object.fromEntries(
    measured.map(({ folder, map }) => {
      const summary = map.getCoverageSummary();
      return [folder, Object.fromEntries(METRICS.map((metric) => [metric, summary[metric].pct]))];
    }),
  );
  return { check: "coverage", outcome: outcomeOf(findings), findings, data };
}

function within(all: CoverageMap, folder: string): CoverageMap {
  const map = createCoverageMap({});
  for (const file of all.files().filter((path) => path.includes(`/${folder}`))) {
    map.addFileCoverage(all.fileCoverageFor(file));
  }
  return map;
}

function tooLow(folder: string, map: CoverageMap, metric: Metric, threshold: number): Finding[] {
  const { covered, total } = map.getCoverageSummary()[metric];
  const pct = total === 0 ? 100 : (100 * covered) / total;
  return pct >= threshold
    ? []
    : [
        {
          rule: "coverage-low",
          message: `Tests reach ${pct.toFixed(2)}% of the ${metric} in ${folder}, under ${threshold}%. Most are missed in ${mostMissed(map, folder, metric)}.`,
        },
      ];
}

function mostMissed(map: CoverageMap, folder: string, metric: Metric): string {
  return map
    .files()
    .map((file) => {
      const { covered, total } = map.fileCoverageFor(file).toSummary()[metric];
      return { file: file.slice(file.indexOf(`/${folder}`) + 1), missed: total - covered };
    })
    .sort((a, b) => b.missed - a.missed)
    .slice(0, 3)
    .filter(({ missed }) => missed > 0)
    .map(({ file, missed }) => `${file} (${missed})`)
    .join(", ");
}
