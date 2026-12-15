import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const PLUGIN_MESSAGE = "No parent-relative imports";

const forbidden = {
  "named-import": 'import { a } from "../a.ts";\nexport const x = a;\n',
  "type-import": 'import type { A } from "../../a.ts";\nexport type X = A;\n',
  "side-effect-import": 'import "../a.ts";\n',
  "named-re-export": 'export { a } from "../a.ts";\n',
  "star-re-export": 'export * as all from "../a.ts";\n',
  "dynamic-import": 'export const a = await import("../a.ts");\n',
};

const allowed = {
  "src-alias": 'import { a } from "#/model/a.ts";\nexport const x = a;\n',
  "test-alias": 'import { a } from "#test/states.ts";\nexport const x = a;\n',
  sibling: 'import { a } from "./a.ts";\nexport const x = a;\n',
  "workspace-package": 'import { a } from "@wargaming/core/a.ts";\nexport const x = a;\n',
  "path-string": 'export const dist = "../app/dist";\n',
};

const roots = [
  "packages/core/src/model",
  "packages/core/test",
  "packages/app/src/renderer",
  "packages/server/scripts",
  "packages/factory/test",
];

function pathOf(root: string, name: string): string {
  return `${root}/${name}.ts`;
}

describe("parent-import ban (biome/plugins/no-parent-imports.grit)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {};
    for (const root of roots) {
      for (const [name, text] of Object.entries({ ...forbidden, ...allowed })) {
        files[pathOf(root, name)] = text;
      }
    }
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
});
