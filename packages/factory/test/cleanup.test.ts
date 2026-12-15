import { describe, expect, it } from "vitest";
import { decideCleanup, factoryWorktree, pickBranchPr } from "../src/cleanup.ts";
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
    expect(factoryWorktree("ticket-12")).toEqual({ kind: "ticket", issue: 12 });
    expect(factoryWorktree("review-27")).toEqual({ kind: "review", pr: 27 });
    expect(factoryWorktree("main")).toBeUndefined();
    expect(factoryWorktree("break-down-table")).toBeUndefined();
    expect(factoryWorktree("ticket-12-mine")).toBeUndefined();
  });
});

describe("decideCleanup", () => {
  it("[tick.cleanup#merged] removes a worktree once its PR is merged and its agents are done", () => {
    const d = decideCleanup(worktree("ticket-2"), pr(10, { state: "merged" }), ["done"]);
    expect(d).toMatchObject({ worktree: "ticket-2", pr: 10, remove: true });
  });

  it("[tick.cleanup#unmerged] keeps a worktree whose PR is open, closed or missing", () => {
    expect(decideCleanup(worktree("ticket-2"), pr(10), []).remove).toBe(false);
    expect(decideCleanup(worktree("review-10"), pr(10, { state: "closed" }), []).remove).toBe(
      false,
    );
    expect(decideCleanup(worktree("ticket-2"), undefined, []).reason).toBe("no PR yet");
  });

  it("[tick.cleanup#live-agent] keeps a merged worktree while an agent there is live", () => {
    for (const state of ["working", "blocked", "waiting"] as const) {
      const d = decideCleanup(worktree("review-10"), pr(10, { state: "merged" }), ["done", state]);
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
