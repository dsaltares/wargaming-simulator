import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Finding } from "#/result.ts";
import type { SourceFile } from "./code.ts";

export const MAX_COPIED_TOKENS = 60;

// Tables of data, whose rows look alike.
const DATA_TABLES: readonly string[] = ["packages/app/src/logic/triumph/terrain-card-data.ts"];

const JSCPD = createRequire(import.meta.url).resolve("jscpd/run-jscpd.js");

const IMPORT = /^import\b[^;]*;/gm;

type Fragment = { name: string; start: number; end: number };
type Report = { duplicates: { firstFile: Fragment; secondFile: Fragment }[] };

/** Blocks of code that appear twice, found by jscpd in a copy of the files without their imports. */
export function copiedBlocks(files: readonly SourceFile[]): Finding[] {
  const folder = mkdtempSync(join(tmpdir(), "copied-blocks-"));
  try {
    for (const { path, text } of files.filter((file) => !DATA_TABLES.includes(file.path))) {
      const copy = join(folder, "code", path);
      mkdirSync(dirname(copy), { recursive: true });
      writeFileSync(copy, text.replace(IMPORT, blankLines));
    }
    return duplicatesIn(folder).map(({ firstFile, secondFile }) => ({
      rule: "copied-block",
      file: secondFile.name,
      line: secondFile.start,
      message: `Lines ${secondFile.start}-${secondFile.end} repeat ${firstFile.name}:${firstFile.start}-${firstFile.end}. Move what they share into one function, hook or component, and pass in what differs.`,
    }));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function blankLines(code: string): string {
  return code.replaceAll(/[^\n]/g, "");
}

function duplicatesIn(folder: string): Report["duplicates"] {
  const options = ["--min-tokens", String(MAX_COPIED_TOKENS), "--reporters", "json", "--silent"];
  execFileSync(process.execPath, [JSCPD, ...options, "--output", folder, "code"], {
    cwd: folder,
    stdio: ["ignore", "ignore", "inherit"],
  });
  const report: Report = JSON.parse(readFileSync(join(folder, "jscpd-report.json"), "utf8"));
  return report.duplicates;
}
