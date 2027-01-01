import type { FactoryConfig } from "#/config.ts";
import { requirementOf, testNameIds } from "#/ids.ts";
import type { Finding } from "#/result.ts";
import type { SourceFile } from "./code.ts";

type BrowserTest = { file: string; line: number; ids: string[] };

// The title of `it("…")`, or of `it.each(…)("…")`.
const TITLE = /(?:\bit(?:\.\w+)?|\))\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*,/g;

// Any string that starts with an ID: a table of cases may hold the titles.
const LITERAL = /["'`](\[[^\]"'`]+\][^"'`\n]*)/g;

/** Browser tests are slow: what a unit test proves gets one browser test, to prove the wiring. */
export function browserTests(
  files: readonly SourceFile[],
  { browserFolder, browserRepeats, browserUnnamed }: FactoryConfig["tests"],
): Finding[] {
  const isBrowser = ({ path }: SourceFile) => path.startsWith(browserFolder);
  const unitIds = new Set(
    files
      .filter((file) => !isBrowser(file))
      .flatMap(({ text }) => [...text.matchAll(LITERAL)])
      .flatMap(([, title = ""]) => testNameIds(title)),
  );
  const tests = files.filter(isBrowser).flatMap(testsIn);
  const repeats = tests.filter(({ ids }) => ids.length > 0 && ids.every((id) => unitIds.has(id)));
  const byRequirement = Map.groupBy(repeats, ({ ids: [id = ""] }) => requirementOf(id));
  const unnamed = tests.filter(({ ids }) => ids.length === 0);
  return [
    ...[...byRequirement].flatMap(([requirement, found]) =>
      tooMany(requirement, found, browserRepeats[requirement] ?? 1),
    ),
    ...(unnamed.length > browserUnnamed
      ? [
          {
            rule: "browser-test-unnamed",
            message: `${unnamed.length} browser tests carry no scenario ID, over the ${browserUnnamed} allowed. Start each name with the scenario it proves, or make it a unit test.`,
          },
        ]
      : []),
  ];
}

function tooMany(requirement: string, tests: BrowserTest[], allowed: number): Finding[] {
  const [extra] = tests.slice(allowed);
  return extra === undefined
    ? []
    : [
        {
          rule: "browser-test-repeats",
          file: extra.file,
          line: extra.line,
          message: `${tests.length} browser tests of [${requirement}] prove scenarios that unit tests prove too, over the ${allowed} allowed. Keep the one that proves the wiring; assert the others' values in the unit tests and delete them here.`,
        },
      ];
}

function testsIn({ path, text }: SourceFile): BrowserTest[] {
  return [...text.matchAll(TITLE)].map((match) => ({
    file: path,
    line: text.slice(0, match.index).split("\n").length,
    ids: testNameIds(match[2] ?? ""),
  }));
}
