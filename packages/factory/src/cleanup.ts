import type { PullRequest } from "./github.ts";
import type { AgentState, OrcaWorktree } from "./orca.ts";

// Which of the factory's own worktrees `/build` may remove. Decided here, not by the agent:
// `orca worktree rm` stays denied in .claude/settings.json, and only `yarn factory cleanup`
// runs it.

/** The worktrees `/build` creates: `issue-<n>` for implementers, `reviewer-issue-<n>` for reviewers. */
export type FactoryWorktree = { kind: "ticket" | "review"; issue: number };

export function factoryWorktree(name: string): FactoryWorktree | undefined {
  const match = /^(reviewer-)?issue-(\d+)$/.exec(name);
  if (!match) {
    return undefined;
  }
  return { kind: match[1] ? "review" : "ticket", issue: Number(match[2]) };
}

export interface CleanupDecision {
  worktree: string;
  id: string;
  pr: number | null;
  remove: boolean;
  reason: string;
}

const LIVE: AgentState[] = ["working", "blocked", "waiting"];

/** A factory worktree goes once its PR is merged and no agent in it is still live. */
export function decideCleanup(
  worktree: OrcaWorktree,
  pr: PullRequest | undefined,
  agents: AgentState[],
): CleanupDecision {
  const decision = (remove: boolean, reason: string): CleanupDecision => ({
    worktree: worktree.name,
    id: worktree.id,
    pr: pr?.number ?? null,
    remove,
    reason,
  });
  if (!pr) {
    return decision(false, "no PR yet");
  }
  if (pr.state !== "merged") {
    return decision(false, `PR #${pr.number} is ${pr.state}`);
  }
  const live = agents.filter((s) => LIVE.includes(s));
  if (live.length > 0) {
    return decision(false, `PR #${pr.number} is merged but an agent is ${live[0]}`);
  }
  return decision(true, `PR #${pr.number} is merged`);
}

/** The merged PR for a branch if there is one, else the most recent. */
export function pickBranchPr(prs: PullRequest[]): PullRequest | undefined {
  return prs.find((p) => p.state === "merged") ?? prs[0];
}

/**
 * The branch whose PR an unlinked factory worktree belongs to. A reviewer's worktree has a
 * branch of its own, so its PR is the one on its ticket's branch.
 */
export function prBranch(
  worktree: OrcaWorktree,
  factory: FactoryWorktree,
  ticketBranch: () => string,
): string {
  return factory.kind === "review" ? ticketBranch() : worktree.branch;
}
