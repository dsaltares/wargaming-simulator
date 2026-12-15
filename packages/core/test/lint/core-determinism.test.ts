import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const PLUGIN_MESSAGE = "Not deterministic across engines";
const CORE = "packages/core/src";
const TRIG = `${CORE}/model/trig.ts`;

const forbiddenMath = [
  "random",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "atan2",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "exp",
  "expm1",
  "log",
  "log1p",
  "log2",
  "log10",
  "pow",
  "cbrt",
  "hypot",
];
const allowedMath = ["round", "floor", "ceil", "abs", "min", "max", "sign", "trunc", "sqrt"];

const forbiddenSyntax = {
  "math-reference": "export const sine = Math.sin;\n",
  "power-operator": "export const square = (v: number) => v ** 2;\n",
  "power-assignment":
    "export function square(v: number) {\n  let r = v;\n  r **= 2;\n  return r;\n}\n",
};
const allowedSyntax = {
  multiply: "export const square = (v: number) => v * v;\n",
  "string-mentions": 'export const text = "Math.sin(1) ** 2 **= 3";\n',
};
const deniedGlobals: [name: string, text: string][] = [
  ["Date", "export const now = () => Date.now();\n"],
  ["performance", "export const now = () => performance.now();\n"],
  ["crypto", "export const id = () => crypto.randomUUID();\n"],
];

const trigWithGlobals = [
  "export const sine = (a: number) => Math.sin(a);",
  "export const cosine = (a: number) => Math.cos(a);",
  "export const now = () => Date.now();",
  "export const tick = () => performance.now();",
  "export const id = () => crypto.randomUUID();",
  "export const text = (v: unknown) => JSON.stringify(v);",
  "",
].join("\n");

function mathCall(fn: string): string {
  return `export const value = (a: number, b: number) => Math.${fn}(a, b);\n`;
}

describe("determinism ban (biome/plugins/core-determinism.grit, noRestrictedGlobals)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {};
    for (const fn of [...forbiddenMath, ...allowedMath]) {
      files[`${CORE}/math-${fn}.ts`] = mathCall(fn);
    }
    for (const [name, text] of Object.entries({ ...forbiddenSyntax, ...allowedSyntax })) {
      files[`${CORE}/${name}.ts`] = text;
    }
    for (const [name, text] of deniedGlobals) {
      files[`${CORE}/global-${name.toLowerCase()}.ts`] = text;
    }
    files[TRIG] = trigWithGlobals;
    files[`${CORE}/model/other.ts`] = mathCall("cos");
    files["packages/app/src/math-sin.ts"] = mathCall("sin");
    files["packages/app/src/global-date.ts"] = "export const now = () => Date.now();\n";
    diagnostics = lintFiles(files);
  });

  it.each(forbiddenMath)("rejects Math.%s in core", (fn) => {
    const found = diagnosticsFor(diagnostics, `${CORE}/math-${fn}.ts`, "plugin");
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain(PLUGIN_MESSAGE);
  });

  it.each(allowedMath)("allows Math.%s in core", (fn) => {
    expect(diagnosticsFor(diagnostics, `${CORE}/math-${fn}.ts`, "plugin")).toEqual([]);
  });

  it.each(Object.keys(forbiddenSyntax))("rejects %s in core", (name) => {
    const found = diagnosticsFor(diagnostics, `${CORE}/${name}.ts`, "plugin");
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain(PLUGIN_MESSAGE);
  });

  it.each(Object.keys(allowedSyntax))("allows %s in core", (name) => {
    expect(diagnosticsFor(diagnostics, `${CORE}/${name}.ts`, "plugin")).toEqual([]);
  });

  it.each(deniedGlobals.map(([name]) => name))("denies the %s global in core", (name) => {
    const file = `${CORE}/global-${name.toLowerCase()}.ts`;
    expect(diagnosticsFor(diagnostics, file, "lint/style/noRestrictedGlobals")).toHaveLength(1);
  });

  it("does not apply outside core", () => {
    expect(diagnosticsFor(diagnostics, "packages/app/src/math-sin.ts", "plugin")).toEqual([]);
    expect(
      diagnosticsFor(
        diagnostics,
        "packages/app/src/global-date.ts",
        "lint/style/noRestrictedGlobals",
      ),
    ).toEqual([]);
  });

  it("exempts model/trig.ts from the Math ban only, keeping its denied globals", () => {
    expect(diagnosticsFor(diagnostics, TRIG, "plugin")).toEqual([]);
    const globals = diagnosticsFor(diagnostics, TRIG, "lint/style/noRestrictedGlobals");
    expect(globals).toHaveLength(4);
    expect(diagnosticsFor(diagnostics, `${CORE}/model/other.ts`, "plugin")).toHaveLength(1);
  });
});
