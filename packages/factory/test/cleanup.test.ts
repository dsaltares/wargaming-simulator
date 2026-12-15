import { describe, expect, it } from "vitest";
import { decideCleanup, factoryWorktree, pickBranchPr, prBranch } from "../src/cleanup.ts";
import type { OrcaWorktree } from "../src/orca.ts";
import { pr } from "./helpers.ts";

const worktree = (name: string): OrcaWorktree => ({
  id: `repo::/w/${name}`,
  projectId: "github:o/r",
  name,
  branch: "",
  linkedPr: null,
  isMain: false,
});

describe("factoryWorktree", () => {
  it("[tick.cleanup#names] recognises only the worktrees /build creates", () => {
    expect(factoryWorktree("issue-12")).toEqual({ kind: "ticket", issue: 12 });
    expect(factoryWorktree("reviewer-issue-27")).toEqual({ kind: "review", issue: 27 });
    expect(factoryWorktree("main")).toBeUndefined();
    expect(factoryWorktree("break-down-table")).toBeUndefined();
    expect(factoryWorktree("issue-12-mine")).toBeUndefined();
  });
});

describe("decideCleanup", () => {
  it("[tick.cleanup#merged] removes a worktree once its PR is merged and its agents are done", () => {
    const d = decideCleanup(worktree("issue-2"), pr(10, { state: "merged" }), ["done"]);
    expect(d).toMatchObject({ worktree: "issue-2", pr: 10, remove: true });
  });

  it("[tick.cleanup#unmerged] keeps a worktree whose PR is open, closed or missing", () => {
    expect(decideCleanup(worktree("issue-2"), pr(10), []).remove).toBe(false);
    expect(
      decideCleanup(worktree("reviewer-issue-2"), pr(10, { state: "closed" }), []).remove,
    ).toBe(false);
    expect(decideCleanup(worktree("issue-2"), undefined, []).reason).toBe("no PR yet");
  });

  it("[tick.cleanup#live-agent] keeps a merged worktree while an agent there is live", () => {
    for (const state of ["working", "blocked", "waiting"] as const) {
      const d = decideCleanup(worktree("reviewer-issue-2"), pr(10, { state: "merged" }), [
        "done",
        state,
      ]);
      expect(d.remove).toBe(false);
      expect(d.reason).toContain(state);
    }
  });
});

describe("pickBranchPr", () => {
  it("[tick.cleanup#branch-pr] prefers the merged PR among a branch's PRs", () => {
    expect(pickBranchPr([pr(2, { state: "closed" }), pr(1, { state: "merged" })])?.number).toBe(1);
    expect(pickBranchPr([pr(2, { state: "open" })])?.number).toBe(2);
    expect(pickBranchPr([])).toBeUndefined();
  });
});

describe("prBranch", () => {
  it("[tick.cleanup#reviewer-pr] looks for a reviewer's PR on its ticket's branch", () => {
    const ticketBranch = () => "ticket/7-add-stand";
    const reviewer = { ...worktree("reviewer-issue-7"), branch: "reviewer-issue-7" };
    const implementer = { ...worktree("issue-7"), branch: "ticket/7-add-stand-renamed" };
    expect(prBranch(reviewer, { kind: "review", issue: 7 }, ticketBranch)).toBe(
      "ticket/7-add-stand",
    );
    expect(prBranch(implementer, { kind: "ticket", issue: 7 }, ticketBranch)).toBe(
      "ticket/7-add-stand-renamed",
    );
  });
});
