# Design

## Context

See proposal.md for why. Phase 0 built factory v0 by hand from `docs/factory/PLAN.md`; this
design keeps that plan's decisions and records where the build departed from it. Day-to-day
conventions (issue formats, labels, review protocol) live in `docs/factory/conventions.md`.

## Goals / Non-Goals

**Goals:** every gate decided by `yarn factory`, CI or GitHub; a human approves every spec
change and merges every protected or spec PR; everything else runs unattended.

**Non-Goals:** scheduling ticks (v0 runs `/build` on demand in Orca, later Orca automations,
then GitHub Actions on a self-hosted runner); multi-repo support.

## Decisions

| Topic | Decision |
|---|---|
| Method | Spec-driven: `openspec/specs/` is the truth, code derives from it |
| Spec format | OpenSpec 2.4.1 (pinned, telemetry off), project schema `factory` forked from `spec-driven` without `tasks.md`; IDs, clarification markers, constitution |
| Backlog and state | GitHub: epic → ticket sub-issues, native blocked-by, labels, PR checks, the `factory/review` status. No separate state store |
| Agents | Claude Code; each role a skill in its own session; models per role in `factory.config.json` |
| Orchestration | `/build` is one stateless tick. `yarn factory next` decides the actions; the skill carries them out with `orca worktree create` / `orca agent launch` and checks session liveness, which only Orca knows |
| Workspace | Yarn 4 workspaces (`nodeLinker: node-modules`, 24 h npm age gate), Node 24 running TypeScript directly (erasable syntax only), Biome, TypeScript 7 `tsc --noEmit`, vitest |
| Product choices | Decided per change in `design.md`, never in the factory |
| Trying a change | No previews: every branch runs end to end locally with one documented command |

### Spec parsing

The plan expected the CLI to read IDs through `openspec show --json` (verified: it returns the
bracketed headers). The CLI instead scans markdown headers itself (`specs.ts`): it also needs
archived changes (for "never reused"), which `openspec show` does not serve, plus file and line
numbers for findings. Structure stays owned by `openspec validate --all --strict`, which
`yarn factory check spec` runs too.

### Gates

`check spec` (ids.*, spec.clarify), `check tickets` (gate.tickets), `check pr` (gate.pr-trace,
gate.pr-human), `check epic` (gate.epic). Exit codes: 0 pass, 1 fail, 2 usage, 3 cannot run,
4 pending. Tests prove scenarios through jest-compatible JSON reports in `reports/tests/`
(trace.tests).

### Human merges

`check pr` fails, and CI labels the PR `needs-human`, when a PR touches a protected path or is
a spec PR. `openspec/` as a whole is a spec path (stricter than the plan, which named only the
constitution): implementation PRs may not edit it (spec drift) and spec PRs are the human's to
merge anyway. The ruleset lets repository admins bypass only through a pull request, so the
human merges those PRs; agents are denied `gh pr merge --admin`, ruleset and repo-settings
changes, and removing `needs-human` in `.claude/settings.json`.

### Review approval

An account can't approve its own PR and every agent acts as the human, so the reviewer posts a
commit status `factory/review` on the head SHA plus a review whose first line is a
`factory-review` marker. The ruleset requires the CI checks `typecheck`, `lint`,
`test`, `spec` and `factory-pr`, the `factory/review` status, and resolved conversations. A new push has no status, so it waits for a new review.

### Caps

Review rounds are counted by `next` from review markers. CI fixes, flaky reruns and rebase
conflicts are counted by the implementer from `fix(ci):` commits and PR comment markers. A PR
with more than `caps.prCommits` commits is escalated as a backstop.

### Lint as feedback

Biome runs the recommended preset plus strict rules (cognitive complexity ≤ 15, ≤ 60 lines per
function outside tests, no skipped or focused tests, no non-null assertions, no floating
promises, import cycles, naming) and a GritQL plugin requiring ID-carrying tests to assert.
The reviewer treats ~10 cognitive complexity as a soft limit. Markdown is not formatted by
Biome (its formatter breaks YAML front matter).

## Risks / Trade-offs

- [Agents act as the human on GitHub] → protected paths, required checks and settings denials
  are the guard rails; they are best effort against a determined agent. Moving the tick to
  GitHub Actions with a bot account would make them hard limits.
- [OpenSpec schema commands are experimental] → version pinned; fallback is the default schema
  with a one-line `tasks.md` pointing to the epic.
- [An implementer that stays alive costs a session per ticket] → fine at concurrency 1; on
  GitHub Actions it would exit after opening the PR and the tick would start fix-up runs.

## How to run it

```
corepack enable && yarn install && yarn check
yarn factory status
```

## Open Questions

- Acceptance tests first: breakdown could land skipped ID-carrying tests that implementation
  tickets un-skip, so an implementer can't write the tests it is graded by.
