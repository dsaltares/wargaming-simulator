import { describe, expect, it } from "vitest";
import { type PrState, planTick, readyTickets } from "../src/plan.ts";
import { config, epic, issue, pr, ticket } from "./helpers.ts";

const t2 = ticket(2, { implements: ["a.b"], scenarios: ["a.b#c"] }, { title: "First thing" });
const t3 = ticket(
  3,
  { implements: ["a.d"], scenarios: ["a.d#e"] },
  { title: "Second", blockedBy: [issue(2)] },
);
const t4 = ticket(4, { implements: ["a.f"], scenarios: ["a.f#g"] }, { title: "Third" });

const green = (p: ReturnType<typeof pr>): PrState => ({
  pr: p,
  statuses: [],
  checkRuns: [{ id: 1, name: "ci", status: "completed", conclusion: "success" }],
});

const kinds = (plan: ReturnType<typeof planTick>) => plan.actions.map((a) => a.kind);

describe("planTick", () => {
  it("[tick.plan#not-ready] does nothing until the epic is labelled ready", () => {
    const plan = planTick(epic("c", [t2], ["epic"]), config, new Map());
    expect(plan.state).toBe("not-ready");
    expect(plan.actions).toEqual([]);
  });

  it("[tick.plan#concurrency] starts unblocked tickets up to the concurrency limit", () => {
    const plan = planTick(epic("c", [t2, t3, t4]), config, new Map());
    expect(plan.actions).toEqual([
      {
        kind: "start-implementer",
        issue: 2,
        title: "First thing",
        branch: "ticket/2-first-thing",
        worktree: "issue-2",
      },
    ]);
    expect(plan.waiting).toEqual([
      { issue: 3, reason: "blocked by #2" },
      { issue: 4, reason: "ready; concurrency 1 is full" },
    ]);
  });

  it("[tick.plan#review] keeps an implementer alive and asks for review once CI is green", () => {
    const p = pr(10, { headRefName: "ticket/2-first-thing", headSha: "abc" });
    const plan = planTick(epic("c", [t2, t4]), config, new Map([[10, green(p)]]));
    expect(plan.inFlight).toEqual([2]);
    expect(kinds(plan)).toEqual(["ensure-implementer", "ensure-reviewer"]);
    expect(plan.actions[1]).toMatchObject({
      pr: 10,
      sha: "abc",
      round: 1,
      worktree: "reviewer-issue-2",
    });
  });

  it("[tick.plan#reviewed] doesn't review again once the head has a review status", () => {
    const p = pr(10, { headRefName: "ticket/2-first-thing" });
    const state = {
      ...green(p),
      statuses: [{ context: "factory/review", state: "failure" as const }],
    };
    expect(kinds(planTick(epic("c", [t2]), config, new Map([[10, state]])))).toEqual([
      "ensure-implementer",
    ]);
  });

  it("[tick.plan#ci-running] waits for CI before review", () => {
    const p = pr(10, { headRefName: "ticket/2-first-thing" });
    const state: PrState = {
      pr: p,
      statuses: [],
      checkRuns: [{ id: 1, name: "ci", status: "in_progress", conclusion: null }],
    };
    const plan = planTick(epic("c", [t2]), config, new Map([[10, state]]));
    expect(kinds(plan)).toEqual(["ensure-implementer"]);
    expect(plan.waiting).toEqual([{ issue: 2, reason: "PR #10: CI is running" }]);
  });

  it("[tick.plan#superseded] judges CI by each check's latest run", () => {
    const p = pr(10, { headRefName: "ticket/2-first-thing" });
    const state: PrState = {
      pr: p,
      statuses: [],
      checkRuns: [
        { id: 2, name: "test", status: "completed", conclusion: "success" },
        { id: 1, name: "test", status: "completed", conclusion: "cancelled" },
        { id: 3, name: "lint", status: "completed", conclusion: "success" },
      ],
    };
    const plan = planTick(epic("c", [t2]), config, new Map([[10, state]]));
    expect(kinds(plan)).toEqual(["ensure-implementer", "ensure-reviewer"]);
  });

  it("[tick.plan#superseded] stays red when the latest run of a check was cancelled", () => {
    const p = pr(10, { headRefName: "ticket/2-first-thing" });
    const state: PrState = {
      pr: p,
      statuses: [],
      checkRuns: [
        { id: 1, name: "test", status: "completed", conclusion: "success" },
        { id: 2, name: "test", status: "completed", conclusion: "cancelled" },
      ],
    };
    const plan = planTick(epic("c", [t2]), config, new Map([[10, state]]));
    expect(kinds(plan)).toEqual(["ensure-implementer"]);
    expect(plan.waiting).toEqual([{ issue: 2, reason: "PR #10: CI is red" }]);
  });

  it("[tick.escalate#rounds] escalates after too many review rounds", () => {
    const review = { body: "<!-- factory-review: changes-requested -->\nno", state: "COMMENTED" };
    const p = pr(10, { headRefName: "ticket/2-first-thing", reviews: [review, review, review] });
    const plan = planTick(epic("c", [t2]), config, new Map([[10, green(p)]]));
    expect(plan.actions).toEqual([
      { kind: "escalate", target: 10, reason: "3 review rounds without passing (cap 3)" },
    ]);
  });

  it("[tick.escalate#needs-human] skips needs-human tickets and reports a stalled epic", () => {
    const stuck = { ...t2, labels: ["ticket", "needs-human"] };
    const plan = planTick(epic("c", [stuck]), config, new Map());
    expect(plan.state).toBe("stalled");
    expect(plan.waiting).toEqual([{ issue: 2, reason: "needs-human" }]);
  });

  it("[tick.plan#complete] asks for the epic check when every ticket is closed", () => {
    const plan = planTick(epic("c", [{ ...t2, state: "closed" }]), config, new Map());
    expect(plan.state).toBe("complete");
    expect(plan.actions).toEqual([{ kind: "check-epic", epic: 1, change: "c" }]);
  });
});

describe("readyTickets", () => {
  it("lists open, unblocked tickets without a PR", () => {
    const prs = [pr(10, { body: "Closes #4" })];
    expect(readyTickets(epic("c", [t2, t3, t4]), config, prs).map((t) => t.number)).toEqual([2]);
  });
});
