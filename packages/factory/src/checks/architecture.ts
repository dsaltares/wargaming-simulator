import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Finding } from "#/result.ts";

const ARCHITECTURE_FILES = ["docs/architecture.md", "docs/architecture/**/*.md"];
export const MAX_ARCHITECTURE_LINES = 150;

/** The architecture stays short: agents read it before every task. */
export function architectureLength(root: string): Finding[] {
  return globSync(ARCHITECTURE_FILES, { cwd: root })
    .sort()
    .flatMap((file) => {
      const lines = readFileSync(join(root, file), "utf8").replace(/\n$/, "").split("\n").length;
      return lines <= MAX_ARCHITECTURE_LINES ? [] : [tooLong(file, lines)];
    });
}

function tooLong(file: string, lines: number): Finding {
  return {
    file,
    rule: "architecture-too-long",
    message: `${lines} lines, over the limit of ${MAX_ARCHITECTURE_LINES}. Keep only the modules, the rules that hold across them and the constraints the code doesn't show; behaviour belongs in openspec/specs/ and a change's decisions in its design.md`,
  };
}
