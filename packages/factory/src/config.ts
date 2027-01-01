import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CannotRun } from "./result.ts";

export type Role = "intent" | "breakdown" | "build" | "implement" | "review";

export interface FactoryConfig {
  /** `owner/name`. Optional: read from `gh repo view` when absent. */
  repo?: string;
  models: Record<Role, string>;
  /** Parallel implementers the tick may run. */
  concurrency: number;
  caps: {
    reviewRounds: number;
    ciFixAttempts: number;
    flakyReruns: number;
    rebaseConflicts: number;
    /** Commits on one PR before the tick escalates it: a backstop for loops the other caps miss. */
    prCommits: number;
  };
  /** Paths a PR may touch only with a human merging it. A trailing `/` means a folder. */
  protectedPaths: string[];
  /** Paths only spec PRs (from `/intent` or the archive PR) may touch. */
  specPaths: string[];
  tests: {
    /** Runs every test suite and writes JSON reports into `reports`. */
    command: string;
    /** Folder of jest-compatible JSON reports (vitest `--reporter=json` writes this format). */
    reports: string;
    /** Folder of the tests that need a real browser; a requirement gets one repeating unit tests. */
    browserFolder: string;
    /** Requirements that need more, and how many: only a human raises these. */
    browserRepeats: Record<string, number>;
    /** Browser tests that may carry no scenario ID. */
    browserUnnamed: number;
    coverage: {
      /** Folder with one folder per test run, each holding istanbul's `coverage-final.json`. */
      reports: string;
      /** Folders that must each meet the thresholds, counting every run together. */
      folders: string[];
      thresholds: { lines: number; functions: number; branches: number };
    };
  };
  traceability: {
    /** Path prefixes not scanned for `req:` citations. */
    ignore: string[];
  };
  branches: {
    /** Implementation branches are `<ticket><issue>-<slug>`. */
    ticket: string;
  };
  labels: {
    epic: string;
    ticket: string;
    ready: string;
    inProgress: string;
    needsHuman: string;
    gap: string;
  };
  /** Commit status the reviewer sets on the PR head. */
  reviewContext: string;
}

export const DEFAULT_CONFIG: FactoryConfig = {
  models: {
    intent: "claude-opus-5-5",
    breakdown: "claude-opus-5-5",
    build: "claude-sonnet-5-5",
    implement: "claude-opus-5-5",
    review: "claude-opus-5-5",
  },
  concurrency: 1,
  caps: { reviewRounds: 3, ciFixAttempts: 3, flakyReruns: 2, rebaseConflicts: 3, prCommits: 25 },
  protectedPaths: [
    "packages/factory/",
    ".claude/",
    ".github/",
    "factory.config.json",
    "AGENTS.md",
    "CLAUDE.md",
    "openspec/constitution.md",
    "openspec/schemas/",
    "openspec/config.yaml",
  ],
  specPaths: ["openspec/"],
  tests: {
    command: "yarn test",
    reports: "reports/tests",
    browserFolder: "packages/app/test/browser/",
    browserRepeats: {},
    browserUnnamed: 0,
    coverage: {
      reports: "reports/coverage",
      folders: [],
      thresholds: { lines: 95, functions: 95, branches: 90 },
    },
  },
  traceability: {
    ignore: ["openspec/", "docs/", "packages/factory/", ".claude/", ".github/", "AGENTS.md"],
  },
  branches: { ticket: "ticket/" },
  labels: {
    epic: "epic",
    ticket: "ticket",
    ready: "ready",
    inProgress: "in-progress",
    needsHuman: "needs-human",
    gap: "gap",
  },
  reviewContext: "factory/review",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function merge<T>(base: T, override: unknown): T {
  if (!isObject(base) || !isObject(override)) {
    return (override ?? base) as T;
  }
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (key.startsWith("$")) {
      continue;
    }
    out[key] = key in out ? merge(out[key], value) : value;
  }
  return out as T;
}

export function loadConfig(root: string): FactoryConfig {
  const path = join(root, "factory.config.json");
  if (!existsSync(path)) {
    return DEFAULT_CONFIG;
  }
  try {
    return merge(DEFAULT_CONFIG, JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    throw new CannotRun(`factory.config.json is not valid JSON: ${(error as Error).message}`, {
      cause: error,
    });
  }
}

/** True when `file` is `pattern` or lies under it (for patterns ending in `/`). */
export function matchesPath(file: string, pattern: string): boolean {
  return pattern.endsWith("/") ? file.startsWith(pattern) : file === pattern;
}

export function matchesAny(file: string, patterns: string[]): boolean {
  return patterns.some((p) => matchesPath(file, p));
}
