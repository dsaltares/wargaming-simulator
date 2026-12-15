import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const LOGIC = "packages/app/src/logic";

const globals = [
  "window",
  "document",
  "navigator",
  "localStorage",
  "HTMLElement",
  "requestAnimationFrame",
  "performance",
];
const imports = [
  "react",
  "react-dom",
  "react-dom/client",
  "three",
  "three/addons/controls/OrbitControls.js",
  "@react-three/fiber",
  "@react-three/drei",
];

function fileName(name: string): string {
  return name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
}

describe("app/src/logic purity (noRestrictedGlobals, noRestrictedImports)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {};
    for (const name of globals) {
      files[`${LOGIC}/global-${fileName(name)}.ts`] = `export const value = () => ${name};\n`;
    }
    for (const name of imports) {
      files[`${LOGIC}/import-${fileName(name)}.ts`] =
        `import * as m from "${name}";\nexport { m };\n`;
    }
    files[`${LOGIC}/pure.ts`] = "export const step = (x: number, dt: number) => x + dt;\n";
    files["packages/app/src/renderer/scene.ts"] =
      'import * as m from "three";\nexport const w = () => window;\nexport { m };\n';
    diagnostics = lintFiles(files);
  });

  it.each(globals)("denies the %s global", (name) => {
    const file = `${LOGIC}/global-${fileName(name)}.ts`;
    expect(diagnosticsFor(diagnostics, file, "lint/style/noRestrictedGlobals")).toHaveLength(1);
  });

  it.each(imports)("denies importing %s", (name) => {
    const file = `${LOGIC}/import-${fileName(name)}.ts`;
    expect(diagnosticsFor(diagnostics, file, "lint/style/noRestrictedImports")).toHaveLength(1);
  });

  it("allows plain functions over data", () => {
    expect(diagnostics.filter((d) => d.file === `${LOGIC}/pure.ts`)).toEqual([]);
  });

  it("does not apply outside src/logic", () => {
    const file = "packages/app/src/renderer/scene.ts";
    expect(diagnosticsFor(diagnostics, file, "lint/style/noRestrictedGlobals")).toEqual([]);
    expect(diagnosticsFor(diagnostics, file, "lint/style/noRestrictedImports")).toEqual([]);
  });
});
