import { beforeAll, describe, expect, it } from "vitest";
import { type Diagnostic, diagnosticsFor, lintFiles } from "./lint.ts";

type Snippet = { path: string; code: string };
type Rule = {
  plugin: string;
  /** Part of the message, which must tell the author what to write instead. */
  says: string;
  rejects: Record<string, Snippet>;
  allows: Record<string, Snippet>;
};

const FRAME_FILE = "packages/app/src/renderer";
const LOGIC = "packages/app/src/logic";

const rules: Rule[] = [
  {
    plugin: "no-index-cast",
    says: "itemAt",
    rejects: {
      "an indexed item cast to its type": {
        path: "packages/core/src/index-cast.ts",
        code: "export const first = (list: number[]) => list[0] as number;\n",
      },
    },
    allows: {
      "an as const": {
        path: "packages/core/src/index-const.ts",
        code: "export const sides = ['a', 'b'] as const;\n",
      },
      "an indexed item left possibly undefined": {
        path: "packages/core/src/index-open.ts",
        code: "export const first = (list: number[]) => list[0] ?? 0;\n",
      },
    },
  },
  {
    plugin: "storage-access",
    says: "browser-storage.ts",
    rejects: {
      "a direct read": {
        path: "packages/app/src/shell/read.ts",
        code: "export const read = () => localStorage.getItem('key');\n",
      },
      "a direct write": {
        path: "packages/app/src/shell/write.ts",
        code: "export const write = (storage: Storage) => storage.setItem('key', 'text');\n",
      },
    },
    allows: {
      "the storage module": {
        path: `${LOGIC}/browser-storage.ts`,
        code: "export const read = (storage: Storage) => storage.getItem('key');\n",
      },
    },
  },
  {
    plugin: "no-stray-colour",
    says: "palette file",
    rejects: {
      "a colour in a layer": {
        path: `${FRAME_FILE}/layer.ts`,
        code: 'export const line = "#ffffff";\n',
      },
      "a short colour": { path: `${LOGIC}/short.ts`, code: 'export const line = "#fff";\n' },
    },
    allows: {
      "a palette file": {
        path: `${LOGIC}/side-colours.ts`,
        code: 'export const blue = "#0000ff";\n',
      },
      "a private-import path": {
        path: `${LOGIC}/path.ts`,
        code: 'export const path = "#/logic/path.ts";\n',
      },
    },
  },
  {
    plugin: "no-frame-allocation",
    says: "module level",
    rejects: {
      "a new vector in a function": {
        path: `${FRAME_FILE}/alloc.ts`,
        code: "import { Vector3 } from 'three';\nexport function up() {\n  return new Vector3(0, 1, 0);\n}\n",
      },
      "a clone in an arrow": {
        path: `${FRAME_FILE}/clone.ts`,
        code: "import type { Vector3 } from 'three';\nexport const copy = (from: Vector3) => from.clone();\n",
      },
    },
    allows: {
      "a scratch object at module level": {
        path: `${FRAME_FILE}/scratch.ts`,
        code: "import { Vector3 } from 'three';\nconst scratch = new Vector3();\nexport const x = () => scratch.x;\n",
      },
      "geometry built once": {
        path: `${FRAME_FILE}/terrain/geometry.ts`,
        code: "import { Vector3 } from 'three';\nexport const up = () => new Vector3(0, 1, 0);\n",
      },
      "one scene search": {
        path: `${FRAME_FILE}/find.ts`,
        code: "import type { Scene } from 'three';\nexport const table = (scene: Scene) => scene.getObjectByName('table');\n",
      },
    },
  },
  {
    plugin: "no-frame-allocation, scene searches",
    says: "namedObjects",
    rejects: {
      "a scene search per item": {
        path: `${FRAME_FILE}/search.ts`,
        code: "import type { Scene } from 'three';\nexport function hide(scene: Scene, names: string[]) {\n  for (const name of names) {\n    scene.getObjectByName(name)?.clear();\n  }\n}\n",
      },
    },
    allows: {},
  },
  {
    plugin: "no-boolean-argument",
    says: "Take an object",
    rejects: {
      "a boolean after another argument": {
        path: "packages/factory/src/flag.ts",
        code: "export function draw(size: number, closed: boolean) {\n  return closed ? size : 0;\n}\n",
      },
    },
    allows: {
      "a lone boolean": {
        path: "packages/core/src/lone.ts",
        code: "export function show(on: boolean) {\n  return on;\n}\n",
      },
      "a named boolean": {
        path: "packages/core/src/named.ts",
        code: "export function draw(size: number, { closed }: { closed: boolean }) {\n  return closed ? size : 0;\n}\n",
      },
      "a callback's type": {
        path: "packages/core/src/callback.ts",
        code: "export function listen(id: string, onSet: (id: string, on: boolean) => void) {\n  onSet(id, id !== '');\n}\n",
      },
    },
  },
  {
    plugin: "no-triumph-import",
    says: "game's pack",
    rejects: {
      "a relative import": {
        path: `${LOGIC}/leak.ts`,
        code: 'import { army } from "./triumph/army.ts";\n\nexport const size = army.size;\n',
      },
      "an aliased import": {
        path: `${FRAME_FILE}/leak.ts`,
        code: 'import { army } from "#/logic/triumph/army.ts";\n\nexport const size = army.size;\n',
      },
    },
    allows: {
      "a pack": {
        path: `${LOGIC}/packs/rules.ts`,
        code: 'import { army } from "#/logic/triumph/army.ts";\n\nexport const size = army.size;\n',
      },
      "Triumph!'s own files": {
        path: `${LOGIC}/triumph/size.ts`,
        code: 'import { army } from "#/logic/triumph/army.ts";\n\nexport const size = army.size;\n',
      },
      "the game state's own types": {
        path: `${LOGIC}/side.ts`,
        code: 'import type { Side } from "@wargaming/core/triumph/battle.ts";\n\nexport const first: Side = "a";\n',
      },
    },
  },
  {
    plugin: "no-test-sleep",
    says: "expect.poll",
    rejects: {
      "an awaited timer": {
        path: "packages/app/test/unit/sleep.test.ts",
        code: "export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));\n",
      },
    },
    allows: {
      "a timer that guards a wait": {
        path: "packages/app/test/unit/guard.test.ts",
        code: "export const guard = () => new Promise((_, reject) => {\n  setTimeout(() => reject(new Error('late')), 10);\n});\n",
      },
    },
  },
];

describe.each(rules)("$plugin", ({ says, rejects, allows }) => {
  let diagnostics: Diagnostic[] = [];
  const found = ({ path }: Snippet) => diagnosticsFor(diagnostics, path, "plugin");

  beforeAll(() => {
    const snippets = [...Object.values(rejects), ...Object.values(allows)];
    diagnostics = lintFiles(Object.fromEntries(snippets.map(({ path, code }) => [path, code])));
  });

  it.each(Object.entries(rejects))("rejects %s and names the fix", (_, snippet) => {
    expect(found(snippet).map(({ message }) => message)).toEqual([expect.stringContaining(says)]);
  });

  if (Object.keys(allows).length > 0) {
    it.each(Object.entries(allows))("allows %s", (_, snippet) => {
      expect(found(snippet)).toEqual([]);
    });
  }
});

describe("size limits", () => {
  it("rejects a source file over 400 lines, not counting blank ones, but not a test", () => {
    const code = (count: number) =>
      Array.from({ length: count }, (_, i) => `export const a${i} = ${i};\n\n`).join("");
    const rule = "lint/style/noExcessiveLinesPerFile";
    const all = lintFiles({
      "packages/core/src/long.ts": code(401),
      "packages/core/src/fits.ts": code(400),
      "packages/core/test/long.test.ts": code(401),
    });

    expect(diagnosticsFor(all, "packages/core/src/long.ts", rule)).toHaveLength(1);
    expect(diagnosticsFor(all, "packages/core/src/fits.ts", rule)).toEqual([]);
    expect(diagnosticsFor(all, "packages/core/test/long.test.ts", rule)).toEqual([]);
  });
});
