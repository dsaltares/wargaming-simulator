import type { FactoryConfig } from "../config.ts";
import { type Epic, findCycle, type Ticket } from "../epic.ts";
import { requirementOf } from "../ids.ts";
import { type CheckResult, type Finding, outcomeOf } from "../result.ts";
import { changeRequirements, findChange, type SpecRepo } from "../specs.ts";

// The mechanical half of the ticket gate, run after `/breakdown` creates an epic.

interface ChangeScope {
  id: string;
  requirements: Set<string>;
  scenarios: Set<string>;
}

/** The ticket carries the fields the implementer and the gates rely on. */
function ticketShape(t: Ticket, ticketLabel: string): Finding[] {
  const ref = `#${t.number}`;
  const missing: [boolean, string, string][] = [
    [
      !t.labels.includes(ticketLabel),
      "ticket-label",
      `${ref} is a sub-issue without the "${ticketLabel}" label`,
    ],
    [t.fields.implements.length === 0, "ticket-implements", `${ref} has no "Implements:" line`],
    [t.fields.scenarios.length === 0, "ticket-scenarios", `${ref} has no "Scenarios:" line`],
    [
      t.fields.acceptanceCriteria.length === 0,
      "ticket-acceptance",
      `${ref} has no items under "## Acceptance criteria"`,
    ],
  ];
  return missing.filter(([bad]) => bad).map(([, rule, message]) => ({ rule, message }));
}

/** Every ID on the ticket belongs to the change, and scenarios come with their requirement. */
function ticketIds(t: Ticket, scope: ChangeScope): Finding[] {
  const ref = `#${t.number}`;
  const unknownRequirements = t.fields.implements
    .filter((id) => !scope.requirements.has(id))
    .map((id) => ({
      rule: "ticket-id-unknown",
      message: `${ref} implements "${id}", which change ${scope.id} does not add or modify`,
    }));
  const scenarioFindings = t.fields.scenarios.flatMap((id): Finding[] => {
    if (!scope.scenarios.has(id)) {
      return [
        {
          rule: "ticket-id-unknown",
          message: `${ref} lists scenario "${id}", which change ${scope.id} does not add or modify`,
        },
      ];
    }
    if (!t.fields.implements.includes(requirementOf(id))) {
      return [
        {
          rule: "ticket-id-prefix",
          message: `${ref} lists scenario "${id}" but not its requirement "${requirementOf(id)}" under Implements`,
        },
      ];
    }
    return [];
  });
  return [...unknownRequirements, ...scenarioFindings];
}

/** Every scenario of the change is on exactly one ticket. */
function coverage(tickets: Ticket[], scope: ChangeScope): Finding[] {
  const owners = new Map<string, number[]>();
  for (const t of tickets) {
    for (const id of t.fields.scenarios.filter((s) => scope.scenarios.has(s))) {
      owners.set(id, [...(owners.get(id) ?? []), t.number]);
    }
  }
  return [...scope.scenarios].flatMap((id): Finding[] => {
    const on = owners.get(id) ?? [];
    if (on.length === 0) {
      return [{ rule: "scenario-unassigned", message: `Scenario "${id}" is on no ticket` }];
    }
    if (on.length > 1) {
      return [
        {
          rule: "scenario-shared",
          message: `Scenario "${id}" is on several tickets: ${on.map((n) => `#${n}`).join(", ")}`,
        },
      ];
    }
    return [];
  });
}

function cycles(tickets: Ticket[]): Finding[] {
  const cycle = findCycle(tickets);
  return cycle
    ? [
        {
          rule: "dependency-cycle",
          message: `Tickets block each other in a cycle: ${cycle.map((n) => `#${n}`).join(" → ")}`,
        },
      ]
    : [];
}

export function checkTickets(repo: SpecRepo, epic: Epic, config: FactoryConfig): CheckResult {
  const change = findChange(repo, epic.change);
  if (!change) {
    return {
      check: "tickets",
      outcome: "fail",
      findings: [
        {
          rule: "change-unknown",
          message: `Epic #${epic.issue.number} names change "${epic.change}", which is not in openspec/changes`,
        },
      ],
    };
  }

  const requirements = changeRequirements(change);
  const scope: ChangeScope = {
    id: change.id,
    requirements: new Set(requirements.map((r) => r.id)),
    scenarios: new Set(requirements.flatMap((r) => r.scenarios.map((s) => s.id))),
  };
  // Gap tickets re-assign scenarios a closed ticket failed to prove; they don't count towards
  // "exactly one ticket per scenario".
  const regular = epic.tickets.filter((t) => !t.labels.includes(config.labels.gap));

  const findings: Finding[] = [
    ...(regular.length === 0
      ? [{ rule: "no-tickets", message: `Epic #${epic.issue.number} has no sub-issues` }]
      : []),
    ...regular.flatMap((t) => [...ticketShape(t, config.labels.ticket), ...ticketIds(t, scope)]),
    ...coverage(regular, scope),
    ...cycles(epic.tickets),
  ];

  return {
    check: "tickets",
    outcome: outcomeOf(findings),
    findings,
    data: { epic: epic.issue.number, change: change.id, tickets: regular.length },
  };
}
