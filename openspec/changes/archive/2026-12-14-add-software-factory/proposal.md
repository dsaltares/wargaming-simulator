# Proposal

## Why

The wargaming simulator is built hands-off: a human approves specs, and agents do the rest.
That only works if every step from approved spec to merged code is driven by mechanical gates
and GitHub state, not by prompts an agent could talk its way past. This change records the
factory that Phase 0 built by hand (it replaces `docs/factory/PLAN.md`), so the factory is
specified, traceable and changed through the same pipeline as the product.

## What Changes

- Spec format: OpenSpec with a project schema (`factory`, no `tasks.md`), stable bracketed IDs
  on every requirement and scenario, `[NEEDS CLARIFICATION: …]` markers, and a constitution.
- `packages/factory`: the `yarn factory` CLI with the spec, tickets, pr and epic gates, the
  tick planner (`next`, `ready`), `status` and `escalate`. Settings in `factory.config.json`.
- Five Claude Code skills: `/intent`, `/breakdown`, `/build`, `/implement`, `/review`.
- GitHub as the state machine: labels, issue and PR templates, CI (`lint-typecheck-test`, `factory-spec`, `factory-pr`),
  the `factory/review` commit status, and a ruleset on `main` with squash auto-merge.
- Strict Biome lint, including complexity limits and a plugin that requires ID-carrying tests
  to assert.

Out of scope: the simulator itself (Phase 1 onwards), running ticks on a schedule or in GitHub
Actions, and acceptance-tests-first breakdown.

## Capabilities

### New Capabilities

- `factory`: the gates and tick planning that move a change from approved spec to merged,
  proved code.

### Modified Capabilities

None.

## Impact

New workspace package `packages/factory`; repository tooling (Yarn 4 workspaces, Biome,
TypeScript, vitest); `.claude/` skills and settings; `.github/` workflow, templates and setup
script. Every later change is built through this pipeline.
