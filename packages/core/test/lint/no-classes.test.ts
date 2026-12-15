import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const PLUGIN_MESSAGE = "No classes";

const forbidden = {
  declaration: "export class Store {}\n",
  "extends-generic": "export class Registry extends Map<string, number> {}\n",
  expression: "export const Store = class {};\n",
  "default-export": "export default class {}\n",
};

const allowed = {
  "error-declaration": "export class InvariantError extends Error {}\n",
  "error-expression": "export const InvariantError = class extends Error {};\n",
  "error-default-export": "export default class extends Error {}\n",
  "plain-function": "export function createStore() {\n  return { size: 0 };\n}\n",
};

const roots = ["packages/core/src", "packages/app/src", "packages/server/src"];

function pathOf(root: string, name: string): string {
  return `${root}/${name}.ts`;
}

describe("class ban (biome/plugins/no-classes.grit)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {};
    for (const root of roots) {
      for (const [name, text] of Object.entries({ ...forbidden, ...allowed })) {
        files[pathOf(root, name)] = text;
      }
    }
    files["packages/core/test/store.test.ts"] = forbidden.declaration;
    files["packages/factory/src/store.ts"] = forbidden.declaration;
    diagnostics = lintFiles(files);
  });

  for (const root of roots) {
    it.each(Object.keys(forbidden))(`rejects %s in ${root}`, (name) => {
      const found = diagnosticsFor(diagnostics, pathOf(root, name), "plugin");
      expect(found).toHaveLength(1);
      expect(found[0]?.message).toContain(PLUGIN_MESSAGE);
    });

    it.each(Object.keys(allowed))(`allows %s in ${root}`, (name) => {
      expect(diagnosticsFor(diagnostics, pathOf(root, name), "plugin")).toEqual([]);
    });
  }

  it("does not apply outside the product packages' src folders", () => {
    expect(diagnosticsFor(diagnostics, "packages/core/test/store.test.ts", "plugin")).toEqual([]);
    expect(diagnosticsFor(diagnostics, "packages/factory/src/store.ts", "plugin")).toEqual([]);
  });
});
