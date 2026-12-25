import { describe, expect, it } from "vitest";
import { checkCode, MAX_COMMENT_LINES, MAX_IMPORTS, MAX_PROPS } from "#/checks/code.ts";

const found = (files: Record<string, string>) =>
  checkCode(Object.entries(files).map(([path, text]) => ({ path, text }))).findings.map(
    ({ rule, file, line }) => ({ rule, file, line }),
  );

describe("factory check code", () => {
  it("finds a helper copied under another name, with other parameter names", () => {
    const original =
      "export function isZero({ x, y }: Point): boolean {\n  return x === 0 && y === 0;\n}\n";
    const same = "export function samePixel(a: Point, b: Point) {\n  return a.x === b.x;\n}\n";
    const renamed =
      "const N = 1;\n\nfunction equalAt(p: Point, q: Point) {\n  return p.x === q.x;\n}\n";

    expect(found({ "a.ts": original + same, "b.ts": renamed })).toEqual([
      { rule: "copied-helper", file: "b.ts", line: 3 },
    ]);
  });

  it("finds a copied arrow function", () => {
    const noop = "const NO_RAYCAST = () => undefined;\n";
    expect(found({ "a.ts": noop, "b.ts": `export ${noop}` })).toHaveLength(1);
  });

  it("allows helpers that differ in a type or a value, and equal data", () => {
    expect(
      found({
        "a.ts": "function top(a: Point) {\n  return a.y + 1;\n}\nconst LIMIT = 10;\n",
        "b.ts": "function top(a: Point) {\n  return a.y + 2;\n}\nconst MOST = 10;\n",
      }),
    ).toEqual([]);
  });

  it("finds a block copied into another function, not counting imports or data tables", () => {
    const imports = Array.from(
      { length: MAX_IMPORTS },
      (_, i) => `import { a${i} } from "./a${i}.ts";\n`,
    );
    const file = (name: string) =>
      `${imports.join("")}export function ${name}(state: State) {
  const listed = new Set(state.ids);
  const moving = state.items.filter(({ id }) => listed.has(id));
  const width = Math.max(...moving.map(({ x }) => x)) - Math.min(...moving.map(({ x }) => x));
  const depth = Math.max(...moving.map(({ y }) => y)) - Math.min(...moving.map(({ y }) => y));
  return ${name}Of(width, depth);
}\n`;
    const [area, perimeter] = [file("area"), file("perimeter")];
    const table = "packages/app/src/logic/triumph/terrain-card-data.ts";

    expect(found({ "a.ts": area, "b.ts": perimeter })).toEqual([
      { rule: "copied-block", file: "b.ts", line: MAX_IMPORTS + 1 },
    ]);
    expect(found({ "a.ts": area, [table]: perimeter })).toEqual([]);
    expect(found({ "a.ts": imports.join(""), "b.ts": imports.join("") })).toEqual([]);
  });

  it("finds a file with too many imports", () => {
    const imports = (count: number) =>
      Array.from({ length: count }, (_, i) => `import { a${i} } from "./a${i}.ts";\n`).join("");

    expect(found({ "a.ts": imports(MAX_IMPORTS) })).toEqual([]);
    expect(found({ "a.ts": imports(MAX_IMPORTS + 1) })).toEqual([
      { rule: "too-many-imports", file: "a.ts", line: undefined },
    ]);
  });

  it("finds a comment that is too long, not counting requirement citations", () => {
    const comment = (count: number) => "// Words.\n".repeat(count);

    expect(found({ "a.ts": `${comment(MAX_COMMENT_LINES)}const a = 1;\n` })).toEqual([]);
    expect(found({ "a.ts": `// req: a.b\n${comment(MAX_COMMENT_LINES)}` })).toEqual([]);
    expect(found({ "a.ts": comment(MAX_COMMENT_LINES + 1) })).toEqual([
      { rule: "long-comment", file: "a.ts", line: 1 },
    ]);
  });

  it("finds an element with too many props, not counting what is inside a prop", () => {
    const element = (count: number) =>
      `const a = (\n  <Menu\n${Array.from({ length: count }, (_, i) => `    a${i}={{\n      b${i},\n    }}\n`).join("")}  />\n);\n`;

    expect(found({ "a.tsx": element(MAX_PROPS) })).toEqual([]);
    expect(found({ "a.tsx": element(MAX_PROPS + 1) })).toEqual([
      { rule: "too-many-props", file: "a.tsx", line: 2 },
    ]);
  });
});
