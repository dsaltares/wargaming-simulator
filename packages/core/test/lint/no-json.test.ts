import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const GLOBAL_RULE = "lint/style/noRestrictedGlobals";
const PLUGIN_MESSAGE = "Use encodeJson/decodeJson";

const DATE = "export const now = () => Date.now();\n";

const globalUses = {
  parse: "export const read = (text: string): unknown => JSON.parse(text);\n",
  stringify: "export const write = (value: unknown) => JSON.stringify(value);\n",
  reference: "export const codec = JSON;\n",
};

const methodCalls = {
  "response-json": "export const read = async (r: Response) => await r.json();\n",
  "hono-json":
    "export const reply = (c: { json: (v: unknown) => unknown }) => c.json({ ok: true });\n",
  "hono-req-json": "export const read = (c: { req: { json: () => unknown } }) => c.req.json();\n",
  "optional-json": "export const read = (r?: { json: () => unknown }) => r?.json();\n",
};

const allowed = {
  "json-file-name": 'export const file = "package.json";\n',
  "json-property": "export const read = (r: { json: unknown }) => r.json;\n",
  "other-method": "export const read = (r: { text: () => unknown }) => r.text();\n",
};

// The ban covers the whole product packages, tests and configs included.
const roots = [
  "packages/core/src",
  "packages/core/test",
  "packages/app/src",
  "packages/server/src",
];
const everything = { ...globalUses, ...methodCalls };

function pathOf(root: string, name: string): string {
  return `${root}/${name}.ts`;
}

describe("JSON ban (noRestrictedGlobals, biome/plugins/no-json-method.grit)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {};
    for (const root of roots) {
      for (const [name, text] of Object.entries({ ...everything, ...allowed })) {
        files[pathOf(root, name)] = text;
      }
    }
    files["packages/app/vite.config.ts"] = globalUses.parse;
    files["packages/app/src/logic/stringify.ts"] = globalUses.stringify;
    files["packages/core/src/date.ts"] = DATE;
    files["packages/app/src/logic/window.ts"] = "export const w = () => window;\n";
    files["packages/core/src/codec.ts"] = [...Object.values(everything), DATE].join("");
    for (const [name, text] of Object.entries(everything)) {
      files[pathOf("packages/factory/src", name)] = text;
    }
    diagnostics = lintFiles(files);
  });

  for (const root of roots) {
    it.each(Object.keys(globalUses))(`denies the JSON global (%s) in ${root}`, (name) => {
      const found = diagnosticsFor(diagnostics, pathOf(root, name), GLOBAL_RULE);
      expect(found).toHaveLength(1);
      expect(found[0]?.message).toContain("JSON");
    });

    it.each(Object.keys(methodCalls))(`rejects a .json() call (%s) in ${root}`, (name) => {
      const found = diagnosticsFor(diagnostics, pathOf(root, name), "plugin");
      expect(found).toHaveLength(1);
      expect(found[0]?.message).toContain(PLUGIN_MESSAGE);
    });

    it.each(Object.keys(allowed))(`allows %s in ${root}`, (name) => {
      expect(diagnostics.filter((d) => d.file === pathOf(root, name))).toEqual([]);
    });
  }

  it("covers config files and src/logic, without lifting their other bans", () => {
    expect(diagnosticsFor(diagnostics, "packages/app/vite.config.ts", GLOBAL_RULE)).toHaveLength(1);
    const logic = diagnosticsFor(diagnostics, "packages/app/src/logic/stringify.ts", GLOBAL_RULE);
    expect(logic).toHaveLength(1);
    expect(diagnosticsFor(diagnostics, "packages/core/src/date.ts", GLOBAL_RULE)).toHaveLength(1);
    const window = diagnosticsFor(diagnostics, "packages/app/src/logic/window.ts", GLOBAL_RULE);
    expect(window).toHaveLength(1);
  });

  it("exempts packages/core/src/codec.ts, which keeps core's determinism ban", () => {
    const found = diagnosticsFor(diagnostics, "packages/core/src/codec.ts", GLOBAL_RULE);
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain("Date");
    expect(diagnosticsFor(diagnostics, "packages/core/src/codec.ts", "plugin")).toEqual([]);
  });

  it.each(Object.keys(everything))("does not apply to packages/factory (%s)", (name) => {
    const file = pathOf("packages/factory/src", name);
    expect(diagnosticsFor(diagnostics, file, GLOBAL_RULE)).toEqual([]);
    expect(diagnosticsFor(diagnostics, file, "plugin")).toEqual([]);
  });
});
