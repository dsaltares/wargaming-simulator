import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Finding } from "#/result.ts";

const ARCHITECTURE_FILE = "docs/architecture.md";
export const MAX_ARCHITECTURE_LINES = 300;

/** The architecture stays an overview: every agent reads all of it before every task. */
export function architectureLength(root: string): Finding[] {
  const path = join(root, ARCHITECTURE_FILE);
  if (!existsSync(path)) {
    return [];
  }
  const lines = readFileSync(path, "utf8").replace(/\n$/, "").split("\n").length;
  if (lines <= MAX_ARCHITECTURE_LINES) {
    return [];
  }
  return [
    {
      file: ARCHITECTURE_FILE,
      rule: "architecture-too-long",
      message: `${lines} lines, over the limit of ${MAX_ARCHITECTURE_LINES}. Keep only the stack, the modules, how they interact and the rules that hold across them; behaviour belongs in openspec/specs/ and a change's decisions in its design.md`,
    },
  ];
}
