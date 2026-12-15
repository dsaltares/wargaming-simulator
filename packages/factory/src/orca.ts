import { spawnSync } from "node:child_process";
import { CannotRun } from "./result.ts";

// Orca knows which worktrees and agent sessions exist; GitHub doesn't. Everything goes through
// the `orca` CLI's JSON output.

export interface OrcaWorktree {
  /** Full Orca id, `<repo-id>::<path>`: the unambiguous selector for `rm`. */
  id: string;
  /** `github:<owner>/<name>` for GitHub repos. */
  projectId: string;
  name: string;
  /** Short branch name, or "" when detached. */
  branch: string;
  linkedPr: number | null;
  isMain: boolean;
}

export type AgentState = "working" | "blocked" | "waiting" | "done";

export interface OrcaAgent {
  worktreeId: string;
  state: AgentState;
}

export interface Removal {
  removed: boolean;
  error?: string;
}

export interface Orca {
  worktrees(): OrcaWorktree[];
  agents(): OrcaAgent[];
  /** Removes a worktree and its merged local branch. Orca refuses if it has uncommitted work. */
  remove(id: string): Removal;
}

interface Envelope<T> {
  ok: boolean;
  result?: T;
  error?: { message?: string; code?: string } | string;
}

interface RawWorktree {
  id: string;
  projectId?: string;
  displayName: string;
  branch: string;
  // biome-ignore lint/style/useNamingConvention: Orca's JSON field name
  linkedPR: number | null;
  isMainWorktree: boolean;
}

function errorText(envelope: Envelope<unknown>, fallback: string): string {
  const { error } = envelope;
  if (typeof error === "string") {
    return error;
  }
  return error?.message ?? error?.code ?? fallback;
}

export class OrcaCli implements Orca {
  private run<T>(args: string[]): { envelope: Envelope<T>; output: string } {
    const result = spawnSync("orca", [...args, "--json"], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) {
      throw new CannotRun(
        `orca ${args.slice(0, 2).join(" ")} could not run: ${result.error.message}`,
      );
    }
    const output = `${result.stdout}${result.stderr}`.trim();
    try {
      return { envelope: JSON.parse(result.stdout) as Envelope<T>, output };
    } catch {
      return { envelope: { ok: false, error: output || `exit ${result.status}` }, output };
    }
  }

  private read<T>(args: string[]): T {
    const { envelope } = this.run<T>(args);
    if (!envelope.ok || envelope.result === undefined) {
      throw new CannotRun(
        `orca ${args.slice(0, 2).join(" ")} failed: ${errorText(envelope, "no result")}`,
      );
    }
    return envelope.result;
  }

  worktrees(): OrcaWorktree[] {
    return this.read<{ worktrees: RawWorktree[] }>(["worktree", "list"]).worktrees.map((w) => ({
      id: w.id,
      projectId: w.projectId ?? "",
      name: w.displayName,
      branch: w.branch.replace(/^refs\/heads\//, ""),
      linkedPr: w.linkedPR,
      isMain: w.isMainWorktree,
    }));
  }

  agents(): OrcaAgent[] {
    return this.read<{ agents: OrcaAgent[] }>(["agent", "list"]).agents.map((a) => ({
      worktreeId: a.worktreeId,
      state: a.state,
    }));
  }

  remove(id: string): Removal {
    // Never --force: Orca's refusal to drop uncommitted work is the safety net.
    const { envelope } = this.run(["worktree", "rm", "--worktree", `id:${id}`, "--delete-branch"]);
    return envelope.ok
      ? { removed: true }
      : { removed: false, error: errorText(envelope, "failed") };
  }
}
