import type { FileCoverageData } from "@vitest/istanbul-lib-coverage";
import { describe, expect, it } from "vitest";
import { checkCoverage } from "#/checks/coverage.ts";

const CORE = "packages/core/src/";
const LOGIC = "packages/app/src/logic/";
const config = (folders: string[]) => ({
  reports: "",
  folders,
  thresholds: { lines: 95, functions: 95, branches: 90 },
});

/** A file with one function per entry of `hits`, each on its own line with an `if`. */
function covered(path: string, hits: number[]): Record<string, FileCoverageData> {
  const at = (index: number) => ({
    start: { line: index + 1, column: 0 },
    end: { line: index + 1, column: 9 },
  });
  const entries = <T>(value: (hit: number, index: number) => T) =>
    Object.fromEntries(hits.map((hit, index) => [index, value(hit, index)]));
  const file = `/repo/${path}`;
  return {
    [file]: {
      path: file,
      statementMap: entries((_, index) => at(index)),
      fnMap: entries((_, index) => ({
        name: `f${index}`,
        decl: at(index),
        loc: at(index),
        line: index + 1,
      })),
      branchMap: entries((_, index) => ({
        type: "if",
        loc: at(index),
        locations: [at(index)],
        line: index + 1,
      })),
      s: entries((hit) => hit),
      f: entries((hit) => hit),
      b: entries((hit) => [hit]),
    },
  };
}

describe("factory check coverage", () => {
  it("counts code as tested when any run reached it", () => {
    const unit = covered(`${CORE}a.ts`, [1, 0]);
    const browser = covered(`${CORE}a.ts`, [0, 3]);

    expect(checkCoverage([unit], config([CORE])).outcome).toBe("fail");
    expect(checkCoverage([unit, browser], config([CORE]))).toMatchObject({
      outcome: "pass",
      data: { [CORE]: { lines: 100, functions: 100, branches: 100 } },
    });
  });

  it("names the metric, the folder and the files missing most", () => {
    const { findings } = checkCoverage([covered(`${CORE}a.ts`, [1, 0])], config([CORE]));

    expect(findings.map(({ rule }) => rule)).toEqual(Array(3).fill("coverage-low"));
    expect(findings[0]?.message).toBe(
      `Tests reach 50.00% of the lines in ${CORE}, under 95%. Most are missed in ${CORE}a.ts (1).`,
    );
  });

  it("applies the thresholds to each folder on its own", () => {
    const core = covered(`${CORE}a.ts`, Array(100).fill(1));
    const logic = covered(`${LOGIC}b.ts`, [0]);

    const { findings } = checkCoverage([{ ...core, ...logic }], config([CORE, LOGIC]));

    expect(findings).toHaveLength(3);
    expect(findings.every(({ message }) => message.includes(LOGIC))).toBe(true);
  });

  it("fails when no run measured a folder", () => {
    const { findings } = checkCoverage([covered(`${CORE}a.ts`, [1])], config([CORE, LOGIC]));

    expect(findings.map(({ rule }) => rule)).toEqual(["coverage-missing"]);
  });
});
