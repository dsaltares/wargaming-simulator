# Factory conventions

The shared contract between the factory's roles (`.claude/skills/`), the `yarn factory` CLI
and GitHub. Settings referenced here live in `factory.config.json`.

## Pipeline

```
change proposed ──► approved ──► broken down ──► build ──► implement ⇄ review ──► merge ──► epic done ──► archived
   (/intent)       (human)      (/breakdown)    (/build)  (/implement, /review)    (auto)    (human tries it)
```

Every transition has a gate; a failed gate returns the work to the previous state.

| Gate | Mechanical | Agent | Human |
|---|---|---|---|
| spec | `yarn factory check spec` | `/intent` reviews for contradictions, ambiguity, untestable scenarios, constitution | Merges the change PR |
| tickets | `yarn factory check tickets <epic>` | `/breakdown` critic: missing work, oversized tickets | Only if escalated |
| pr | CI + `yarn factory check pr` | `/review` sets `factory/review` | Only if escalated or protected |
| epic | `yarn factory check epic <epic>` | Final review against the change | Tries it, merges the archive PR |

## Issues

**Epic**: labelled `epic`. Title `<change-id>: <summary>`. Body:

```
Change: <change-id>

<one paragraph: what the change delivers>
```

Labelled `ready` once `yarn factory check tickets` passes. Closed by the archive PR, which also
updates `docs/architecture.md` if the change altered the stack, the modules or a rule that holds
across them, and a package's file in `docs/architecture/` if it brought or removed a constraint
that the code doesn't show. Most changes do neither. The spec gate limits each file's length.

**Ticket**: a sub-issue of the epic, labelled `ticket`. Body:

```
Change: <change-id>
Implements: <requirement-id>, …
Scenarios: <scenario-id>, …

## Context
<what to build and where; cite design.md sections>

## Acceptance criteria
- [ ] <observable outcome>
- [ ] Every scenario above has a test whose name starts with its ID
```

Order between tickets uses GitHub's native "blocked by" relationship, never prose.

**Gap ticket**: like a ticket, also labelled `gap`, opened by the tick when the epic gate finds
an unproved scenario. A second gap for the same epic escalates instead.

## Labels

| Label | Meaning |
|---|---|
| `epic`, `ticket` | Issue kinds |
| `ready` | The epic passed the ticket gate; `/build` may drive it |
| `in-progress` | An implementer owns the ticket |
| `gap` | Opened by the epic gate |
| `needs-human` | Automation leaves this alone until a human removes the label |

## Branches, worktrees, PRs

- Ticket branch `ticket/<issue>-<slug>`, Orca worktree `issue-<issue>`, based on `origin/main`.
- Review worktree `reviewer-issue-<issue>`.
- Both are removed by `yarn factory cleanup` (run every `/build` tick) once the PR is merged.
- PR title: conventional commit (`feat(measure): show straight-line distance`).
- PR body starts with `Closes #<issue>`, then the ticket's `Implements:` and `Scenarios:` lines.
- Squash auto-merge (`gh pr merge --auto --squash`) once CI, `factory/review` and resolved
  conversations allow it. Never `--admin`.

## Review protocol

- The reviewer posts one PR review (`gh pr review --comment`) whose first line is
  `<!-- factory-review: pass -->` or `<!-- factory-review: changes-requested -->`.
- Inline comments start with `blocking:` or `nit:`. A `blocking:` comment must be fixed; a
  `nit:` may be fixed or answered. Either way the implementer resolves the thread (the ruleset
  requires resolved conversations), and the next review checks the fixes.
- The reviewer sets commit status `factory/review` on the head SHA it reviewed:
  `success` or `failure`. A new push has no status, so the PR waits for a new review.
- The reviewer stays alive like the implementer: it re-reviews every new head once CI is green,
  and exits when the PR merges, closes or is labelled `needs-human`. `/build` only relaunches it
  when no reviewer agent is alive.
- Review rounds are counted from `changes-requested` reviews; at the cap the tick escalates.

## Commit markers the caps count

- CI fix commits start with `fix(ci):`. More than `caps.ciFixAttempts` for the same failing
  check: escalate.
- Each rebase that needed conflict resolution posts a PR comment `<!-- factory-rebase -->`.
  More than `caps.rebaseConflicts`: escalate.
- Each flaky rerun posts `<!-- factory-rerun: <check> -->`. More than `caps.flakyReruns`:
  escalate.

## Traceability

- Code: `// req: <requirement-id>` next to the code that implements it.
- Tests: the test name starts with the scenario ID: `it("[measure.distance#units] shows cm", …)`.
  A test carrying an ID must assert (a Biome plugin enforces it).
- Test runners write jest-compatible JSON into `reports/tests/` (vitest: `--reporter=json`).

## Escalation

`yarn factory escalate <issue|pr> "<why>"` labels `needs-human` and comments. Escalate rather
than guess: ambiguous or wrong spec, a cap reached, a protected path needed, a decision only the
human can make.
