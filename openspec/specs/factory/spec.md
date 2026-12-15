# factory Specification

## Purpose

The software factory moves a change from an approved spec to merged code proved by tests,
deciding every gate mechanically from the repository and GitHub state.

## Requirements

### Requirement: [ids.format] Every requirement and scenario carries a well-formed ID
The spec gate SHALL fail when a requirement or scenario header in the living specs or an
in-flight change lacks a bracketed ID, when an ID is malformed, or when a scenario ID does not
start with its requirement's ID followed by `#`.

#### Scenario: [ids.format#missing] Header without an ID
- **GIVEN** an in-flight change with `### Requirement: No id`
- **WHEN** the spec gate runs
- **THEN** it fails with an `id-missing` finding at that file and line

#### Scenario: [ids.format#malformed] Malformed ID
- **WHEN** a requirement header is `### Requirement: [Bad] Name`
- **THEN** the spec gate fails with an `id-malformed` finding

#### Scenario: [ids.format#prefix] Scenario outside its requirement
- **GIVEN** requirement `a.b` with scenario `a.other#c`
- **WHEN** the spec gate runs
- **THEN** it fails with an `id-prefix` finding

### Requirement: [ids.unique] IDs are unique
The spec gate SHALL fail when an ID is defined twice in the living specs, when an ADDED
requirement reuses a living ID, or when two in-flight changes introduce the same new ID.

#### Scenario: [ids.unique#living] Duplicate in the living specs
- **WHEN** two spec files define `measure.distance`
- **THEN** the spec gate fails with an `id-duplicate` finding

#### Scenario: [ids.unique#added] ADDED requirement that already exists
- **GIVEN** `measure.distance` is in the living specs
- **WHEN** a change ADDs `measure.distance`
- **THEN** the spec gate fails with an `id-exists` finding

#### Scenario: [ids.unique#in-flight] Same new ID in two changes
- **WHEN** two in-flight changes both ADD `a.b`
- **THEN** the spec gate fails with `id-conflict` findings

### Requirement: [ids.stable] IDs never change and are never reused
The spec gate SHALL fail when an in-flight change introduces an ID that the archive shows was
used before and is no longer in the living specs, or when a RENAMED requirement changes its ID.

#### Scenario: [ids.stable#reuse] Reusing a removed ID
- **GIVEN** an archived change added `old.thing` and a later archived change removed it
- **WHEN** a new change ADDs `old.thing`
- **THEN** the spec gate fails with an `id-reused` finding

#### Scenario: [ids.stable#rename] RENAMED changes the ID
- **WHEN** a RENAMED block goes FROM `[measure.distance]` TO `[measure.length]`
- **THEN** the spec gate fails with a `rename-id` finding

### Requirement: [spec.clarify] Clarification markers block the spec gate
The spec gate SHALL fail while any `[NEEDS CLARIFICATION` marker remains in the living specs or
in any file of an in-flight change, and SHALL ignore archived changes.

#### Scenario: [spec.clarify#marker] Marker in a proposal
- **GIVEN** an in-flight proposal containing `[NEEDS CLARIFICATION: inches or cm?]` on line 3
- **WHEN** the spec gate runs
- **THEN** it fails with a `needs-clarification` finding at that file and line

#### Scenario: [spec.clarify#archive] Archived changes are history
- **GIVEN** an archived change with a marker and a header without an ID
- **WHEN** the spec gate runs
- **THEN** it passes

### Requirement: [gate.tickets] The ticket gate checks an epic against its change
The ticket gate SHALL fail unless every scenario the change adds or modifies is on exactly one
non-gap ticket, every ticket lists its requirement and scenario IDs and acceptance criteria,
every listed ID belongs to the change, and the blocked-by graph has no cycle.

#### Scenario: [gate.tickets#pass] Complete breakdown
- **WHEN** each scenario is on exactly one well-formed ticket and dependencies are acyclic
- **THEN** the ticket gate passes

#### Scenario: [gate.tickets#coverage] Unassigned and shared scenarios
- **WHEN** one scenario is on no ticket and another is on two
- **THEN** the ticket gate fails with `scenario-unassigned` and `scenario-shared` findings

#### Scenario: [gate.tickets#fields] Incomplete ticket
- **WHEN** a ticket has no acceptance criteria and lists IDs outside the change
- **THEN** the ticket gate fails with `ticket-acceptance` and `ticket-id-unknown` findings

#### Scenario: [gate.tickets#cycle] Dependency cycle
- **WHEN** ticket #2 is blocked by #3 and #3 by #2
- **THEN** the ticket gate fails with a `dependency-cycle` finding naming `#2 → #3 → #2`

### Requirement: [gate.pr-trace] PRs prove their ticket's scenarios
The PR gate SHALL fail when a scenario listed on the PR's ticket has no passing test whose name
starts with its ID, or when code (`req:` citations) or tests cite an ID that is in no spec and
no in-flight change.

#### Scenario: [gate.pr-trace#pass] Every scenario proved
- **WHEN** each scenario on the ticket has a passing test carrying its ID
- **THEN** the PR gate passes

#### Scenario: [gate.pr-trace#untested] Untested or failing scenario
- **WHEN** one ticket scenario's only test fails and another has no test
- **THEN** the PR gate fails with a `scenario-untested` finding for each

#### Scenario: [gate.pr-trace#unknown] Citation of an unknown ID
- **WHEN** code cites `req: los.ghost` and a test name starts with `[los.ghost#x]`
- **THEN** the PR gate fails with `citation-unknown` findings

### Requirement: [gate.pr-living] Living scenarios stay proved
The PR gate SHALL fail when a scenario in `openspec/specs/` has no passing test, unless an
in-flight change modifies or removes its requirement. It applies only when there are test
reports.

#### Scenario: [gate.pr-living#lost] A living scenario loses its test
- **GIVEN** `measure.distance#units` is in `openspec/specs/`
- **WHEN** no passing test carries `measure.distance#units`
- **THEN** the PR gate fails with a `living-unproved` finding for `measure.distance#units`

#### Scenario: [gate.pr-living#changing] Requirement an in-flight change modifies
- **GIVEN** an in-flight change that modifies `measure.distance`
- **WHEN** no passing test carries `measure.distance#units`
- **THEN** the PR gate reports no `living-unproved` finding

### Requirement: [gate.pr-human] Some PRs need a human merge
The PR gate SHALL fail, and report that a human must merge, for a PR touching a protected path
or a spec PR (touching `openspec/` without a ticket). It SHALL fail an implementation PR that
edits `openspec/`, and a PR that closes no ticket.

#### Scenario: [gate.pr-human#protected] Protected path
- **WHEN** a PR touches `.github/workflows/ci.yml`
- **THEN** the PR gate fails with `protected-paths` and reports a human merge

#### Scenario: [gate.pr-human#spec-pr] Spec PR
- **WHEN** a PR without a ticket touches `openspec/changes/add-los/proposal.md`
- **THEN** the PR gate fails with `spec-pr` and reports a human merge

#### Scenario: [gate.pr-human#drift] Implementation PR edits a spec
- **WHEN** a PR closing a ticket touches `openspec/specs/los/spec.md`
- **THEN** the PR gate fails with `spec-drift`

#### Scenario: [gate.pr-human#no-ticket] No ticket
- **WHEN** a PR touching only product code closes no ticket
- **THEN** the PR gate fails with `no-ticket`

### Requirement: [gate.epic] The epic gate proves the whole change
The epic gate SHALL report pending while any ticket is open, and otherwise SHALL pass only when
every scenario the change adds or modifies has a passing test, listing the unproved ones.

#### Scenario: [gate.epic#pending] Open tickets
- **WHEN** a ticket of the epic is still open
- **THEN** the epic gate is pending

#### Scenario: [gate.epic#pass] All proved
- **WHEN** every ticket is closed and every scenario has a passing test
- **THEN** the epic gate passes

#### Scenario: [gate.epic#unproved] Unproved scenario
- **WHEN** every ticket is closed but `los.blocked#wall` has no passing test
- **THEN** the epic gate fails and lists `los.blocked#wall` as unproved

### Requirement: [tick.plan] Each tick is planned mechanically
The tick planner SHALL do nothing for an epic not labelled ready, start unblocked tickets up to
the concurrency limit, keep implementers of in-progress tickets alive, keep a reviewer alive for
each head commit without a review once CI is green (judged by each check's latest run), and
request the epic gate when every ticket is closed.

#### Scenario: [tick.plan#not-ready] Epic not ready
- **WHEN** the epic lacks the `ready` label
- **THEN** the plan's state is `not-ready` with no actions

#### Scenario: [tick.plan#concurrency] Concurrency limit
- **GIVEN** concurrency 1 and two unblocked tickets
- **WHEN** the tick is planned
- **THEN** it starts one implementer and reports the other as waiting

#### Scenario: [tick.plan#review] Review after green CI
- **WHEN** a ticket's PR head has green CI and no `factory/review` status
- **THEN** the plan keeps the implementer alive and keeps a reviewer alive for that head

#### Scenario: [tick.plan#ci-running] No review while CI runs
- **WHEN** CI on the PR head is still running
- **THEN** the plan asks for no reviewer and the ticket waits on CI

#### Scenario: [tick.plan#superseded] Only each check's latest run counts
- **GIVEN** a PR head where a check has a cancelled run and a later successful run
- **WHEN** the tick is planned
- **THEN** CI on that head is green and the plan keeps a reviewer alive for it

#### Scenario: [tick.plan#reviewed] One review per head
- **WHEN** the PR head already has a `factory/review` status
- **THEN** the plan asks for no reviewer

#### Scenario: [tick.plan#complete] Epic complete
- **WHEN** every ticket is closed
- **THEN** the plan's state is `complete` and it requests the epic gate

### Requirement: [tick.escalate] Caps and needs-human stop automation
The tick planner SHALL escalate a PR that reaches the review-round cap, and SHALL skip tickets
labelled `needs-human`, reporting the epic as stalled when nothing else can move.

#### Scenario: [tick.escalate#rounds] Review-round cap
- **GIVEN** a cap of 3 review rounds
- **WHEN** a PR has three `changes-requested` reviews
- **THEN** the plan escalates the PR

#### Scenario: [tick.escalate#needs-human] Needs-human ticket
- **WHEN** the only open ticket is labelled `needs-human`
- **THEN** the plan's state is `stalled` and the ticket is reported as waiting

### Requirement: [tick.cleanup] Worktrees of merged work are removed
`yarn factory cleanup` SHALL consider only the worktrees `/build` creates (`issue-<issue>` for
implementers and `reviewer-issue-<issue>` for reviewers), and SHALL remove one only when its PR
is merged and no agent in it is `working`, `blocked` or `waiting`; otherwise it keeps the
worktree and says why. When a
worktree's PR is not linked, it SHALL use the branch's merged PR if there is one, else the most
recent; for a reviewer worktree that branch is its ticket's branch.

#### Scenario: [tick.cleanup#names] Only factory worktrees
- **WHEN** worktrees are named `issue-12`, `reviewer-issue-27`, `main`, `break-down-table` and
  `issue-12-mine`
- **THEN** only `issue-12` (implementer, issue 12) and `reviewer-issue-27` (reviewer, issue 27)
  are factory worktrees

#### Scenario: [tick.cleanup#merged] Merged and idle
- **GIVEN** worktree `issue-2` whose PR #10 is merged and whose agent is `done`
- **WHEN** cleanup decides
- **THEN** it removes the worktree

#### Scenario: [tick.cleanup#unmerged] Not merged
- **WHEN** a worktree's PR is open, closed without merging, or missing
- **THEN** cleanup keeps it, with the reason `no PR yet` when there is no PR

#### Scenario: [tick.cleanup#live-agent] Live agent
- **GIVEN** a worktree whose PR is merged
- **WHEN** an agent in it is `working`, `blocked` or `waiting`
- **THEN** cleanup keeps it and the reason names that state

#### Scenario: [tick.cleanup#branch-pr] PR found by branch
- **WHEN** a branch has PR #2 closed and PR #1 merged
- **THEN** cleanup uses PR #1
- **AND** for a branch with only PR #2 open, it uses PR #2

#### Scenario: [tick.cleanup#reviewer-pr] A reviewer's PR is on its ticket's branch
- **GIVEN** worktree `reviewer-issue-7` on branch `reviewer-issue-7`, with no linked PR
- **WHEN** cleanup looks for its PR
- **THEN** it looks on ticket 7's branch, `ticket/7-<slug>`
- **AND** for `issue-7` it looks on the worktree's own branch

### Requirement: [trace.tests] Tests carry scenario IDs at the start of their name
The factory SHALL read jest-compatible JSON test reports and SHALL count a test as carrying an
ID only when its name starts with that bracketed ID.

#### Scenario: [trace.tests#leading] Only leading IDs count
- **WHEN** test names are `[a.b#c] [a.b#d] both` and `shows [a.b#c] later`
- **THEN** the first carries `a.b#c` and `a.b#d` and the second carries none

#### Scenario: [trace.tests#report] Jest-compatible reports
- **WHEN** a vitest JSON report lists a passing `[a.b#c] works` and a failing `plain`
- **THEN** the factory reads `a.b#c` as passing and the other test as carrying no ID
