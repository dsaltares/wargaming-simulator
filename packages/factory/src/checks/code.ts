import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { FactoryConfig } from "#/config.ts";
import { type CheckResult, type Finding, outcomeOf } from "#/result.ts";
import { browserTests } from "./browser-tests.ts";
import { copiedBlocks } from "./copied-blocks.ts";

/** Checks of the product's source that Biome can't make: it reads one file at a time. */

export type SourceFile = { path: string; text: string };

type Declaration = { name: string; path: string; line: number; body: string };

export const MAX_IMPORTS = 30;
export const MAX_COMMENT_LINES = 6;
export const MAX_PROPS = 10;

// The shadcn components are generated, and copy each other by design.
const GENERATED = "packages/app/src/components/ui/";

// Tables naming every command: each new command adds imports, and nothing else.
const REGISTRIES: readonly string[] = [
  "packages/core/src/apply-command.ts",
  "packages/core/src/commands/command.ts",
];

const DECLARATION =
  /^(?:export )?(?:async )?function (\w+)[\s\S]*?^\}$|^(?:export )?const (\w+)\b[\s\S]*?;$/gm;
const COMMENT = /^[ \t]*\/\*\*[\s\S]*?\*\/|(?:^[ \t]*\/\/(?! req:).*\n?)+/gm;

export function loadSources(root: string): SourceFile[] {
  return load(root, "packages/*/src/**/*.{ts,tsx}").filter(
    ({ path }) => !path.startsWith(GENERATED),
  );
}

export function loadTests(root: string): SourceFile[] {
  return load(root, "packages/{app,core}/test/**/*.test.{ts,tsx}");
}

function load(root: string, pattern: string): SourceFile[] {
  return globSync(pattern, { cwd: root })
    .sort()
    .map((path) => ({ path, text: readFileSync(join(root, path), "utf8") }));
}

export function checkCode(
  files: readonly SourceFile[],
  tests: readonly SourceFile[],
  config: FactoryConfig["tests"],
): CheckResult {
  const findings = [
    ...copiedHelpers(files),
    ...copiedBlocks(files),
    ...files.flatMap(tooManyImports),
    ...files.flatMap(longComments),
    ...files.flatMap(tooManyProps),
    ...browserTests(tests, config),
  ];
  return { check: "code", outcome: outcomeOf(findings), findings };
}

function copiedHelpers(files: readonly SourceFile[]): Finding[] {
  const copies = Map.groupBy(files.flatMap(declarations), ({ body }) => body);
  return [...copies.values()].flatMap(([first, ...rest]) =>
    first === undefined
      ? []
      : rest
          .filter(({ path }) => path !== first.path)
          .map(({ name, path, line }) => ({
            rule: "copied-helper",
            file: path,
            line,
            message: `\`${name}\` is a copy of \`${first.name}\` in ${first.path}:${first.line}. Keep one, exported from the lowest layer that needs it, and import it here.`,
          })),
  );
}

function declarations({ path, text }: SourceFile): Declaration[] {
  return [...text.matchAll(DECLARATION)].flatMap((match) => {
    const name = match[1] ?? match[2] ?? "";
    const isFunction = match[1] !== undefined || match[0].includes("=>");
    return isFunction
      ? [{ name, path, line: lineAt(text, match.index), body: normalized(match[0], name) }]
      : [];
  });
}

/** The declaration without its own name, its parameters' names, `export` and spacing. */
function normalized(code: string, name: string): string {
  const parameters = /\(([^()]*)\)/.exec(code)?.[1] ?? "";
  const names = [...parameters.matchAll(/(?:^|,)\s*(\w+)\??:/g)].map((match) => match[1] ?? "");
  const anonymous = names.reduce(
    (body, parameter, i) => body.replaceAll(new RegExp(`(?<![.\\w])${parameter}\\b`, "g"), `$${i}`),
    code.replace(/^export /, "").replaceAll(new RegExp(`\\b${name}\\b`, "g"), "$"),
  );
  return anonymous.replaceAll(/\s+|,(?=\s*[)\]}])/g, "");
}

function tooManyImports({ path, text }: SourceFile): Finding[] {
  const count = [...text.matchAll(/^import\b/gm)].length;
  return count <= MAX_IMPORTS || REGISTRIES.includes(path)
    ? []
    : [
        {
          rule: "too-many-imports",
          file: path,
          message: `${count} imports, over the ${MAX_IMPORTS} allowed: this file knows too much. Move each feature's wiring into a hook or component of its own, next to the feature.`,
        },
      ];
}

function longComments({ path, text }: SourceFile): Finding[] {
  return [...text.matchAll(COMMENT)]
    .map((match) => ({
      line: lineAt(text, match.index),
      lines: match[0].trimEnd().split("\n").length,
    }))
    .filter(({ lines }) => lines > MAX_COMMENT_LINES)
    .map(({ line, lines }) => ({
      rule: "long-comment",
      file: path,
      line,
      message: `A ${lines}-line comment, over the ${MAX_COMMENT_LINES} allowed. Name things so the code explains itself; keep only what the code can't say.`,
    }));
}

// Biome puts each prop of a long element on its own line, two spaces in from the element.
function tooManyProps({ path, text }: SourceFile): Finding[] {
  return [...text.matchAll(/^( *)<([A-Z][\w.]*)\n([\s\S]*?)^\1\/?>/gm)]
    .map(([, indent = "", element = "", props = ""], i, all) => ({
      element,
      line: lineAt(text, all[i]?.index ?? 0),
      count: [...props.matchAll(new RegExp(`^${indent}  [\\w{]`, "gm"))].length,
    }))
    .filter(({ count }) => count > MAX_PROPS)
    .map(({ element, line, count }) => ({
      rule: "too-many-props",
      file: path,
      line,
      message: `<${element}> takes ${count} props, over the ${MAX_PROPS} allowed. Pass the object they come from, group the ones used together, or read them in the child with a hook.`,
    }));
}

function lineAt(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}
