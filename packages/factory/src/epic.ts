import type { FactoryConfig } from "./config.ts";
import type { GitHub, Issue } from "./github.ts";
import { CannotRun } from "./result.ts";
import { parseTicket, type TicketFields } from "./tickets.ts";

export interface Ticket extends Issue {
  fields: TicketFields;
  blockedBy: Issue[];
}

export interface Epic {
  issue: Issue;
  change: string;
  tickets: Ticket[];
}

/** `12`, `#12` or a change ID → the epic issue. */
export function resolveEpic(gh: GitHub, config: FactoryConfig, ref: string): Issue {
  const number = /^#?(\d+)$/.exec(ref)?.[1];
  if (number) {
    return gh.issue(Number(number));
  }
  const matches = gh
    .searchIssues([config.labels.epic], "all")
    .filter((i) => parseTicket(i.body).change === ref);
  const open = matches.filter((i) => i.state === "open");
  const pick = open[0] ?? matches[0];
  if (!pick) {
    throw new CannotRun(`No issue labelled "${config.labels.epic}" has "Change: ${ref}"`);
  }
  if (open.length > 1) {
    throw new CannotRun(
      `Several open epics carry "Change: ${ref}": ${open.map((i) => `#${i.number}`).join(", ")}`,
    );
  }
  return pick;
}

export function loadEpic(gh: GitHub, config: FactoryConfig, ref: string): Epic {
  const issue = resolveEpic(gh, config, ref);
  const change = parseTicket(issue.body).change;
  if (!change) {
    throw new CannotRun(`Epic #${issue.number} has no "Change: <change-id>" line`);
  }
  const tickets = gh
    .subIssues(issue.number)
    .filter((t) => t.stateReason !== "not_planned")
    .map((t) => ({ ...t, fields: parseTicket(t.body), blockedBy: gh.blockedBy(t.number) }));
  return { issue, change, tickets };
}

/** Returns one cycle among the tickets, as issue numbers, or undefined if the graph is acyclic. */
export function findCycle(tickets: Ticket[]): number[] | undefined {
  const inEpic = new Set(tickets.map((t) => t.number));
  const edges = new Map(
    tickets.map((t) => [t.number, t.blockedBy.map((b) => b.number).filter((n) => inEpic.has(n))]),
  );
  const state = new Map<number, "visiting" | "done">();
  const stack: number[] = [];

  const visit = (n: number): number[] | undefined => {
    if (state.get(n) === "done") {
      return undefined;
    }
    if (state.get(n) === "visiting") {
      return [...stack.slice(stack.indexOf(n)), n];
    }
    state.set(n, "visiting");
    stack.push(n);
    for (const next of edges.get(n) ?? []) {
      const cycle = visit(next);
      if (cycle) {
        return cycle;
      }
    }
    stack.pop();
    state.set(n, "done");
    return undefined;
  };

  for (const t of tickets) {
    const cycle = visit(t.number);
    if (cycle) {
      return cycle;
    }
  }
  return undefined;
}
