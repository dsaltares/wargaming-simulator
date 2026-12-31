import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

const PLUGIN_MESSAGE = "The app imports only `import type";
const ROUTER = "@wargaming/server/trpc/router.ts";

const forbidden = {
  "value-import": `import { appRouter } from "${ROUTER}";\nexport const x = appRouter;\n`,
  "inline-type-import": `import { type AppRouter } from "${ROUTER}";\nexport type X = AppRouter;\n`,
  "type-import-of-another-file": `import type { Auth } from "@wargaming/server/auth/auth.ts";\nexport type X = Auth;\n`,
  "namespace-type-import": `import type * as router from "${ROUTER}";\nexport type X = router.AppRouter;\n`,
  "side-effect-import": `import "@wargaming/server/main.ts";\n`,
  "re-export": `export { appRouter } from "${ROUTER}";\n`,
  "type-re-export": `export type { AppRouter } from "${ROUTER}";\n`,
  "dynamic-import": `export const router = await import("${ROUTER}");\n`,
};

const allowed = {
  "router-type": `import type { AppRouter } from "${ROUTER}";\nexport type X = AppRouter;\n`,
  "router-types": `import type { AppRouter, TrpcContext } from "${ROUTER}";\nexport type X = [AppRouter, TrpcContext];\n`,
  "core-import": 'import { a } from "@wargaming/core/a.ts";\nexport const x = a;\n',
};

const roots = ["packages/app/src/pages", "packages/app/test/browser"];

const pathOf = (root: string, name: string) => `${root}/${name}.ts`;

describe("server-import ban in the app (biome/plugins/no-server-import.grit)", () => {
  let diagnostics: Diagnostic[] = [];

  beforeAll(() => {
    const files: Record<string, string> = {
      "packages/server/src/main-import.ts": `import { appRouter } from "${ROUTER}";\nexport const x = appRouter;\n`,
    };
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

  it("leaves the server's own imports alone", () => {
    expect(diagnosticsFor(diagnostics, "packages/server/src/main-import.ts", "plugin")).toEqual([]);
  });
});
