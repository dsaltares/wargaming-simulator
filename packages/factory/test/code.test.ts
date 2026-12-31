import { describe, expect, it } from "vitest";
import { browserTests } from "#/checks/browser-tests.ts";
import { checkCode, MAX_COMMENT_LINES, MAX_IMPORTS, MAX_PROPS } from "#/checks/code.ts";
import { DEFAULT_CONFIG } from "#/config.ts";

const found = (files: Record<string, string>) =>
  checkCode(sources(files), [], DEFAULT_CONFIG.tests).findings.map(({ rule, file, line }) => ({
    rule,
    file,
    line,
  }));

const sources = (files: Record<string, string>) =>
  Object.entries(files).map(([path, text]) => ({ path, text }));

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

describe("browser tests in factory check code", () => {
  const Browser = "packages/app/test/browser/a.test.tsx";
  const Unit = "packages/app/test/unit/a.test.ts";
  const it_ = (...titles: string[]) =>
    titles.map((title) => `it("${title}", () => {});\n`).join("");
  const rules = (files: Record<string, string>, config = {}) =>
    browserTests(sources(files), { ...DEFAULT_CONFIG.tests, ...config }).map(({ rule, line }) => [
      rule,
      line,
    ]);

  it("allows a requirement one browser test of what unit tests prove", () => {
    const unit = it_("[a.b#c] adds", "[a.b#d] refuses");
    expect(rules({ [Unit]: unit, [Browser]: it_("[a.b#c] adds") })).toEqual([]);
    expect(rules({ [Unit]: unit, [Browser]: it_("[a.b#c] adds", "[a.b#d] refuses") })).toEqual([
      ["browser-test-repeats", 2],
    ]);
  });

  it("doesn't count scenarios that only a browser test proves", () => {
    const browser = it_("[a.b#c] adds", "[a.b#focus] focuses", "[a.b#c] [a.b#drag] drags");
    expect(rules({ [Unit]: it_("[a.b#c] adds"), [Browser]: browser })).toEqual([]);
  });

  it("counts tests across files, and each it.each once", () => {
    const each = 'it.each([\n  [1, f(2)],\n])("[a.b#c] adds %i", () => {});\n';
    expect(rules({ [Unit]: each, [Browser]: each })).toEqual([]);
    expect(
      rules({ [Unit]: each, [Browser]: each, [Browser.replace("a.test", "b.test")]: each }),
    ).toHaveLength(1);
  });

  it("reads the unit tests' IDs from a table of titles", () => {
    const table = 'it.each([\n  ["[a.b#c] adds", 1],\n])("%s", () => {});\n';
    const browser = it_("[a.b#c] adds", "[a.b#c] adds again");
    expect(rules({ [Unit]: table, [Browser]: browser })).toHaveLength(1);
  });

  it("allows a requirement more when the config says so", () => {
    const files = { [Unit]: it_("[a.b#c] adds"), [Browser]: it_("[a.b#c] adds", "[a.b#c] drags") };
    expect(rules(files, { browserRepeats: { "a.b": 2 } })).toEqual([]);
  });

  it("finds a browser test without a scenario ID, over the number allowed", () => {
    const files = { [Browser]: it_("adds") };
    expect(rules(files)).toEqual([["browser-test-unnamed", undefined]]);
    expect(rules(files, { browserUnnamed: 1 })).toEqual([]);
  });
});
