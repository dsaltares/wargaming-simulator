import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

// Lint-gate tests for the repo-wide biome.json (core, app and server paths) live here only
// because core is the Node test package; add new lint fixtures to this folder.

const repoRoot = resolve(import.meta.dirname, "../../../..");
const biomeBin = join(repoRoot, "node_modules", "@biomejs", "biome", "bin", "biome");

export type Diagnostic = { file: string; rule: string; message: string };

/**
 * Lints source snippets as if they lived at the given repository paths, with the repository's
 * Biome config and plugins, so path-scoped overrides apply. The files are written to a
 * temporary copy of the config, never into the working tree.
 */
export function lintFiles(files: Record<string, string>): Diagnostic[] {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "wargaming-lint-")));
  try {
    cpSync(join(repoRoot, "biome.json"), join(dir, "biome.json"));
    cpSync(join(repoRoot, "biome", "plugins"), join(dir, "biome", "plugins"), { recursive: true });
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    const result = spawnSync(
      process.execPath,
      [biomeBin, "lint", "--vcs-enabled=false", "--reporter=github", "--max-diagnostics=none", "."],
      { cwd: dir, encoding: "utf8" },
    );
    return parseGithubReport(dir, `${result.stdout}\n${result.stderr}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function parseGithubReport(dir: string, output: string): Diagnostic[] {
  const line = /^::error title=([^,]+),file=(.+?),line=\d+.*?::(.*)$/;
  return output.split(/\r?\n/).flatMap((text) => {
    const match = line.exec(text);
    if (!match) {
      return [];
    }
    const [, rule = "", file = "", message = ""] = match;
    return [{ rule, file: relative(dir, file).split(sep).join("/"), message }];
  });
}

/** The diagnostics a file got from one rule (`plugin` for Grit plugins). */
export function diagnosticsFor(all: Diagnostic[], file: string, rule: string): Diagnostic[] {
  return all.filter((d) => d.file === file && d.rule === rule);
}
