# Software Factory: Bootstrap Plan

Status: draft, 2026-12-14. Once factory v0 exists, this document is rewritten as the
factory's own OpenSpec change and spec, and then deleted.

## 1. Decisions

| Topic | Decision |
|---|---|
| Method | Spec driven development. Specs are the source of truth and always correct; code is derived from them |
| Spec format | OpenSpec, plus three additions: clarification markers, a constitution, and traceable IDs (section 2) |
| Tickets | GitHub Issues: epic → sub-issues, native "blocked by" dependencies |
| State | GitHub is the state machine: issue open/closed, a few labels, PR checks. No separate state store |
| Human gates | You approve every spec change. Everything after is automated. Any agent can escalate with `needs-human`, which removes the item from automation until you clear it |
| Protected paths | Any PR touching the factory, CI, agent skills or settings needs a human (section 6) |
| Agents | Claude Code only. Each role runs in its own session; model is configurable per role |
| GitHub | Private repo on Pro: rulesets, required checks, squash auto-merge |
| Orchestration | A stateless tick: reads GitHub, acts, exits. v0 runs it on demand from Orca; later from Orca automations, then GitHub Actions on a self-hosted runner |
| Workspace | Yarn workspaces. Only `packages/factory` is defined now; everything else is decided by specs |
| Technical choices | Libraries, frameworks, layout and deployment for the product are decided in specs (`design.md`), not here |
| Trying a change | No preview deployments. Every branch must run end to end locally with one documented command, so you can check it out, run it and give feedback |

## 2. Spec format

OpenSpec is the base: [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec), with
its CLI (`@fission-ai/openspec`, version pinned, telemetry off) as a dev dependency. The
claims in this section were checked against OpenSpec 2.4.1 on 2026-12-14.

```
openspec/
  config.yaml                   # schema: factory; project context and rules
  schemas/factory/              # forked from the built-in spec-driven schema, without tasks.md
  constitution.md               # project-wide principles (see additions)
  specs/<capability>/spec.md    # living truth: ### Requirement (SHALL/MUST) + #### Scenario (WHEN/THEN)
  changes/<change-id>/
    proposal.md                 # why, what changes, capabilities affected
    design.md                   # how: architecture, contracts, technical choices
    specs/<capability>/spec.md  # deltas: ADDED / MODIFIED / REMOVED / RENAMED requirements
  changes/archive/              # merged changes, deltas folded into specs/
```

Mapping to your friend's terms: the requirements and scenarios in the spec deltas are the
**intent**, `proposal.md` gives its why, and `design.md` is the **spec**
(architecture, contracts, technical choices).

One **change** is the unit that goes through the factory:

1. The proposal and the spec deltas are written and approved.
2. The change is broken down into a GitHub epic with tickets.
3. The tickets are built.
4. The change is archived, which merges its deltas into `specs/`.

**The backlog lives in GitHub, not in `tasks.md`.** This fits OpenSpec. We use a
project-local schema (`openspec schema fork spec-driven factory`) with the `tasks`
artifact removed. `openspec status` then counts a change as complete after its proposal,
specs and design, and `validate` and `archive` work unchanged. Schema commands are marked
experimental, so we pin the version. If they break, the fallback is the default schema plus
a one-line `tasks.md` that points to the epic.

### IDs

Every requirement and scenario carries a stable ID **in its header**:

```markdown
### Requirement: [measure.distance] Measure straight-line distance
The system SHALL show the straight-line distance between two points the player picks.

#### Scenario: [measure.distance#units] Game system units
- **GIVEN** the game system measures in centimetres
- **WHEN** the player picks two points 10 cm apart
- **THEN** the tool shows 10 cm
```

- **Requirement ID:** `<area>.<slug>`. The area is a short prefix picked when the requirement is created, and it doesn't depend on the capability's folder, so moving folders never changes IDs.
- **Scenario ID:** `<requirement-id>#<slug>`.
- **Stable for good:** an ID never changes, and is never reused after its requirement is REMOVED.
- **Checked:** OpenSpec accepts these headers under `--strict`. IDs survive archive, RENAMED (the ID stays in both the FROM and TO names) and MODIFIED. `openspec show <spec> --type spec --json` returns them, so the factory CLI doesn't need its own markdown parser.

IDs are referenced everywhere, in the same plain form:

| Where | Form |
|---|---|
| Tickets | `Implements: measure.distance` and `Scenarios: measure.distance#units, …` |
| PRs | Copied from the ticket |
| Code | `// req: measure.distance` |
| Tests | Name starts with the scenario ID: `it("[measure.distance#units] shows cm")` |
| Specs | `design.md` and other specs may cite IDs |

`factory check spec` enforces:
- every requirement and scenario has an ID
- IDs are unique across `specs/` and all in-flight changes
- no ID matches one removed earlier (the archive keeps the history)
- every scenario belongs to its requirement's prefix.

### Other additions
1. **Clarification markers** (from Spec Kit). A change may contain `[NEEDS CLARIFICATION: …]` while it is being written. The spec gate fails while any remain.
2. **Constitution** (from Spec Kit). A short list of project-wide principles that reviewers check against. The first one: any branch runs end to end with one documented command.

### Validation in CI
Any PR touching `openspec/` runs `openspec validate --all --strict` and `factory check spec`.

### Who checks that scenarios are tested
Nobody has to remember: the checks are mechanical and run in CI and in the tick. The test
runner writes a JSON report, and the factory reads which tests passed and which IDs they
carry.

| Check | Runs where | Fails when |
|---|---|---|
| `factory check pr` | CI, on every PR (the implementer also runs it locally) | A scenario listed on the linked ticket has no passing test carrying its ID; or code/tests cite an ID that doesn't exist |
| `factory check epic <change>` | The orchestrator tick, when the epic's last ticket closes | Any scenario in the change has no passing test. The tick then opens a gap ticket, or escalates on the second failure |
| `factory status` | Locally, any time | Never fails: reports each requirement as defined, implemented (code cites it) or proved (all its scenarios have passing tests) |

When `check epic` passes, the tick opens the **archive PR** (`openspec archive <change>`).
It touches `openspec/`, so you merge it. That's also when you're told the change is done
and given the command to run it.

Later option: acceptance tests first. Breakdown would create test tickets that land skipped
tests, and implementation tickets would un-skip them, so an implementer couldn't write the
tests it is graded by.

## 3. Pipeline

```
 change proposed ──► approved ──► broken down ──► build ──► implement ⇄ review ──► merge ──► epic done ──► archived
      (you + /intent)     (you)     (/breakdown)    (tick)    (one per ticket)          (auto)   (you try it)
```

Every transition has a gate. A failed gate returns the work to the previous state.

| Gate | Mechanical (factory CLI / CI) | Agent | Human |
|---|---|---|---|
| spec | `openspec validate --all --strict`; `factory check spec` (IDs, no clarification markers left) | Reviewer looks for contradictions, ambiguity, untestable scenarios, conflicts with existing specs and with the constitution | **You merge the change PR** |
| tickets | Every scenario in the change assigned to exactly one ticket; dependency graph is acyclic; each ticket lists its requirement and scenario IDs and its acceptance criteria | Critic checks for missing work and for tickets too large for one agent | none (unless escalated) |
| pr | CI: typecheck, lint, format, tests; `factory check pr` (traceability, protected paths) | Reviewer session sets the `factory/review` status | none (unless escalated, or protected paths touched) |
| epic | All tickets closed; every scenario has a passing test with its ID | Final review against the change | Notification to you with the command to run the branch; your feedback goes back into `/intent` |

**Review approval mechanism.** GitHub won't let an account approve its own PR, and every
agent acts as you. So the reviewer posts a commit status `factory/review` on the PR head
SHA. The ruleset requires CI, `factory/review`, and resolved conversations. A new push has
no status yet, so it stays blocked until re-reviewed.

**Breakdown and ambiguity.** Breakdown should almost never need to ask questions: open
technical choices belong in `design.md`, and the spec gate rejects unresolved markers. If
breakdown still finds ambiguity, it escalates with `needs-human` and doesn't guess.

**Ticket granularity.** A ticket is one agent's work: one PR, reviewable in one sitting.
There are no size labels; the breakdown critic flags tickets that are too big. Early tickets
will mostly be serial, because they share scaffolding.

## 4. Roles

| Role | Trigger | Does | Done when |
|---|---|---|---|
| `/intent` | You, interactively | Questions you closely; runs quick research spikes when facts are needed (library capabilities, formats); writes the proposal, spec deltas and design; runs the spec gate; opens the change PR | You merge the PR |
| `/breakdown <change>` | You, or a tick | Creates the epic, tickets and dependencies; runs the ticket gate | Gate passes; epic labelled ready |
| `/build [<epic>]` | You in Orca (v0), later on a schedule or an event | **One stateless tick:** reads the epic and its PRs from GitHub; starts implementers for unblocked tickets, up to the concurrency limit (`orca worktree create` + `orca agent launch`); starts reviewers for PRs waiting on review; re-launches dead sessions; applies caps and escalations; then exits. Running it in a loop drives the epic | All tickets closed, or everything left is `needs-human` |
| `/implement <issue>` | Tick | Branch, tests, local checks, opens the PR; then **stays alive** watching CI and review, fixing, replying and rebasing | PR merged or escalated |
| `/review <pr>` | Tick | Reviews the diff against the ticket, spec and constitution; leaves `blocking:` / `nit:` comments; sets `factory/review` | Status set for the current head SHA |

Every role is a skill that can also run headlessly (`claude -p "/implement 42"`). The
implementer staying alive is the simplest way to start. If we move to GitHub Actions,
where idle sessions cost runner time, the implementer can instead exit after opening the PR
and let the tick start "address feedback" runs. The PR thread then serves as its memory.

## 5. Factory package (`packages/factory`)

A TypeScript CLI, run as `yarn factory …`. Agents use it for every gate decision, so a
prompt can't change a gate's result.

```
factory check spec|tickets|pr|epic
factory ready <epic>                 # unblocked tickets, as JSON
factory status [<epic>]              # requirement/scenario coverage, ticket graph
factory escalate <issue|pr> "<why>"
```
Exit codes: `0` pass, `1` fail (findings printed), `3` cannot run, `4` pending.
Settings (models per role, concurrency, caps) live in `factory.config.json`.

## 6. Limits, escalation and protected paths

- **Review rounds:** after N rounds (default 3) without the reviewer passing the PR, `needs-human`.
- **CI fixes:** after N fix attempts on the same failing check (default 3), escalate. Flaky reruns are counted separately and also capped.
- **Rebase loops:** repeated conflicts on the same ticket get escalated.
- **Concurrency:** limit on parallel implementers. Start at 1; raise once things are stable.
- **Spec drift:** implementation PRs may not edit `openspec/`. A wrong spec gets escalated and goes back through `/intent`.
- **Protected paths:** a PR touching `packages/factory/`, `.claude/`, `.github/`, `factory.config.json`, `AGENTS.md` or the constitution gets `needs-human` and is never auto-merged. Agents can't weaken their own gates.

## 7. Phase 0: build factory v0 by hand

1. Yarn workspace, `packages/factory` skeleton, lint/format/typecheck/test, CI workflow.
2. `openspec init` with the `factory` schema (no tasks); constitution; `AGENTS.md`; spec templates carrying IDs.
3. `factory` CLI gates; CI job for spec PRs.
4. The five skills, `factory.config.json`, and the `.claude/settings.json` allowlist for unattended runs.
5. GitHub setup: labels, issue/PR templates, ruleset on `main`, auto-merge, protected-path enforcement.
6. Rewrite this document as the factory's own OpenSpec change and archive it.

Then Phase 1: the first real `/intent` for the simulator, built with concurrency 1 while you watch.
