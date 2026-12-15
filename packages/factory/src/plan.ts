import type { FactoryConfig } from "./config.ts";
import type { Epic, Ticket } from "./epic.ts";
import type { CheckRun, CommitStatus, PullRequest } from "./github.ts";
import { closingIssues, slugify, ticketFromBranch } from "./tickets.ts";

// One tick of `/build`, decided mechanically. The skill only carries the actions out (and
// checks that sessions are alive, which only Orca knows), so a prompt can't change what the
// tick decides.

/** First line of every review the reviewer posts. */
export const REVIEW_MARKER = /^<!--\s*factory-review:\s*(pass|changes-requested)\b/;

export type Action =
  | { kind: "start-implementer"; issue: number; title: string; branch: string; worktree: string }
  | {
      kind: "ensure-implementer";
      issue: number;
      pr: number | null;
      branch: string;
      worktree: string;
    }
  | {
      kind: "ensure-reviewer";
      pr: number;
      issue: number;
      sha: string;
      round: number;
      worktree: string;
    }
  | { kind: "escalate"; target: number; reason: string }
  | { kind: "check-epic"; epic: number; change: string };

export type EpicState = "not-ready" | "building" | "stalled" | "complete";

export interface TickPlan {
  epic: number;
  change: string;
  state: EpicState;
  concurrency: number;
  inFlight: number[];
  actions: Action[];
  /** Why tickets that aren't moving aren't moving. */
  waiting: { issue: number; reason: string }[];
}

export interface PrState {
  pr: PullRequest;
  statuses: CommitStatus[];
  checkRuns: CheckRun[];
}

export function branchFor(
  config: FactoryConfig,
  ticket: { number: number; title: string },
): string {
  return `${config.branches.ticket}${ticket.number}-${slugify(ticket.title)}`;
}

export function worktreeFor(ticket: { number: number }): string {
  return `issue-${ticket.number}`;
}

export function reviewWorktreeFor(ticket: { number: number }): string {
  return `reviewer-issue-${ticket.number}`;
}

export function prForTicket(
  config: FactoryConfig,
  ticket: number,
  prs: PullRequest[],
): PullRequest | undefined {
  return prs.find(
    (pr) =>
      ticketFromBranch(pr.headRefName, config.branches.ticket) === ticket ||
      closingIssues(pr.body).includes(ticket),
  );
}

export function reviewRounds(pr: PullRequest): number {
  return pr.reviews.filter((r) => REVIEW_MARKER.exec(r.body)?.[1] === "changes-requested").length;
}

const GREEN = new Set(["success", "neutral", "skipped"]);

/** Each check's latest run: a re-run or a newer workflow run supersedes a cancelled one. */
function latestRuns(all: CheckRun[]): CheckRun[] {
  const byName = new Map<string, CheckRun>();
  for (const run of all) {
    const seen = byName.get(run.name);
    if (!seen || run.id > seen.id) {
      byName.set(run.name, run);
    }
  }
  return [...byName.values()];
}

// req: tick.plan
function ciState(all: CheckRun[]): "green" | "red" | "running" | "none" {
  const runs = latestRuns(all);
  if (runs.length === 0) {
    return "none";
  }
  if (runs.some((r) => r.status !== "completed")) {
    return "running";
  }
  return runs.every((r) => GREEN.has(r.conclusion ?? "")) ? "green" : "red";
}

/** What one ticket contributes to a tick. */
interface TicketStep {
  inFlight: boolean;
  ready: boolean;
  actions: Action[];
  waiting: { issue: number; reason: string }[];
}

const step = (partial: Partial<TicketStep>): TicketStep => ({
  inFlight: false,
  ready: false,
  actions: [],
  waiting: [],
  ...partial,
});

/** A ticket with an open PR: escalate on caps, keep the implementer and reviewer alive. */
function planPr(ticket: Ticket, state: PrState, config: FactoryConfig): TicketStep {
  const { pr } = state;
  const wait = (reason: string) =>
    step({ inFlight: true, waiting: [{ issue: ticket.number, reason }] });
  const escalate = (reason: string) =>
    step({ inFlight: true, actions: [{ kind: "escalate", target: pr.number, reason }] });

  if (pr.labels.includes(config.labels.needsHuman)) {
    return wait(`PR #${pr.number} is needs-human`);
  }
  const rounds = reviewRounds(pr);
  if (rounds >= config.caps.reviewRounds) {
    return escalate(`${rounds} review rounds without passing (cap ${config.caps.reviewRounds})`);
  }
  if (pr.commits > config.caps.prCommits) {
    return escalate(
      `${pr.commits} commits on the PR (cap ${config.caps.prCommits}); the implementer looks stuck`,
    );
  }

  const ensure: Action = {
    kind: "ensure-implementer",
    issue: ticket.number,
    pr: pr.number,
    branch: pr.headRefName,
    worktree: worktreeFor(ticket),
  };
  const reviewed = state.statuses.some((s) => s.context === config.reviewContext);
  const ci = ciState(state.checkRuns);
  if (reviewed) {
    return step({ inFlight: true, actions: [ensure] });
  }
  if (ci !== "green") {
    return step({
      inFlight: true,
      actions: [ensure],
      waiting: [{ issue: ticket.number, reason: `PR #${pr.number}: CI is ${ci}` }],
    });
  }
  const review: Action = {
    kind: "ensure-reviewer",
    pr: pr.number,
    issue: ticket.number,
    sha: pr.headSha,
    round: rounds + 1,
    worktree: reviewWorktreeFor(ticket),
  };
  return step({ inFlight: true, actions: [ensure, review] });
}

/** A ticket without a PR: in progress, blocked, or ready to start. */
function planTicket(ticket: Ticket, state: PrState | undefined, config: FactoryConfig): TicketStep {
  if (ticket.labels.includes(config.labels.needsHuman)) {
    return step({ waiting: [{ issue: ticket.number, reason: "needs-human" }] });
  }
  if (state) {
    return planPr(ticket, state, config);
  }
  if (ticket.labels.includes(config.labels.inProgress)) {
    const ensure: Action = {
      kind: "ensure-implementer",
      issue: ticket.number,
      pr: null,
      branch: branchFor(config, ticket),
      worktree: worktreeFor(ticket),
    };
    return step({ inFlight: true, actions: [ensure] });
  }
  const blockers = ticket.blockedBy.filter((b) => b.state === "open");
  if (blockers.length > 0) {
    const reason = `blocked by ${blockers.map((b) => `#${b.number}`).join(", ")}`;
    return step({ waiting: [{ issue: ticket.number, reason }] });
  }
  return step({ ready: true });
}

/** The epic-level states that stop a tick before it looks at tickets. */
function epicGate(
  epic: Epic,
  config: FactoryConfig,
): Pick<TickPlan, "state" | "actions" | "waiting"> | undefined {
  const { labels } = config;
  const number = epic.issue.number;
  if (epic.issue.labels.includes(labels.needsHuman)) {
    return {
      state: "stalled",
      actions: [],
      waiting: [{ issue: number, reason: "epic is labelled needs-human" }],
    };
  }
  if (!epic.issue.labels.includes(labels.ready)) {
    const reason = `epic is not labelled "${labels.ready}"; run /breakdown and its ticket gate first`;
    return { state: "not-ready", actions: [], waiting: [{ issue: number, reason }] };
  }
  if (epic.tickets.every((t) => t.state === "closed")) {
    return {
      state: "complete",
      actions: [{ kind: "check-epic", epic: number, change: epic.change }],
      waiting: [],
    };
  }
  return undefined;
}

export function planTick(
  epic: Epic,
  config: FactoryConfig,
  prStates: Map<number, PrState>,
): TickPlan {
  const base = { epic: epic.issue.number, change: epic.change, concurrency: config.concurrency };
  const gate = epicGate(epic, config);
  if (gate) {
    return { ...base, ...gate, inFlight: [] };
  }

  const allPrs = [...prStates.values()].map((s) => s.pr);
  const open = epic.tickets.filter((t) => t.state === "open");
  const steps = open.map((ticket) => {
    const linked = prForTicket(config, ticket.number, allPrs);
    return { ticket, ...planTicket(ticket, linked && prStates.get(linked.number), config) };
  });

  const inFlight = steps.filter((s) => s.inFlight).map((s) => s.ticket.number);
  const ready = steps.filter((s) => s.ready).map((s) => s.ticket);
  const slots = Math.max(0, config.concurrency - inFlight.length);
  const starts: Action[] = ready.slice(0, slots).map((ticket) => ({
    kind: "start-implementer",
    issue: ticket.number,
    title: ticket.title,
    branch: branchFor(config, ticket),
    worktree: worktreeFor(ticket),
  }));
  const queued = ready.slice(slots).map((ticket) => ({
    issue: ticket.number,
    reason: `ready; concurrency ${config.concurrency} is full`,
  }));

  const actions = [...steps.flatMap((s) => s.actions), ...starts];
  return {
    ...base,
    state: actions.length === 0 && inFlight.length === 0 ? "stalled" : "building",
    inFlight,
    actions,
    waiting: [...steps.flatMap((s) => s.waiting), ...queued],
  };
}

/** Tickets an implementer could start now, ignoring the concurrency limit. */
export function readyTickets(epic: Epic, config: FactoryConfig, prs: PullRequest[]): Ticket[] {
  return epic.tickets.filter(
    (t) =>
      t.state === "open" &&
      !t.labels.includes(config.labels.needsHuman) &&
      !t.labels.includes(config.labels.inProgress) &&
      t.blockedBy.every((b) => b.state === "closed") &&
      !prForTicket(config, t.number, prs),
  );
}
