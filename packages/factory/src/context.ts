import { execFileSync } from "node:child_process";
import type { FactoryConfig } from "./config.ts";
import type { GitHub } from "./github.ts";
import type { Orca } from "./orca.ts";

export interface Context {
  root: string;
  config: FactoryConfig;
  json: boolean;
  github(): GitHub;
  orca(): Orca;
}

export function git(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}
