---
name: build
description: Run one stateless tick of the factory for an epic - read GitHub, start implementers and reviewers in Orca, keep sessions alive, escalate at caps, remove worktrees of merged PRs, and finish the epic when every ticket is closed. Use to drive a ready epic; run it repeatedly (e.g. with /loop) to drive the epic to completion.
argument-hint: "[<epic number or change-id>]"
---

# /build [<epic>]

One tick: read state, act, exit. Do not wait for agents to finish and do not do their work.
Every decision comes from `yarn factory next`; your job is to carry out its actions and to
check what only Orca knows (whether sessions are alive). Conventions:
`docs/factory/conventions.md`. Models per role: `factory.config.json` → `models`.

Run from a factory checkout on `main` (not a ticket worktree):
`git fetch origin && git switch --detach origin/main && yarn install --immutable`.

## 1. Pick the epic

With no argument, take the open epics labelled `ready`
(`gh issue list --label epic --label ready --state open`) and tick each in turn.

## 2. Plan

```
yarn factory next <epic>
```

It prints JSON: `state`, `actions`, `waiting`. Carry out each action below in order. If
`state` is `stalled` or `not-ready`, report `waiting` to the human and stop.

## 3. Actions

Find a worktree by name with `orca worktree list --json` (`displayName`), and its agents with
`orca agent list --worktree name:<worktree> --json` (`state`: working, blocked, waiting, done).

**start-implementer** `{issue, branch, worktree}`
```
gh issue edit <issue> --add-label in-progress
orca worktree create --name <worktree> --branch <branch> --base-branch origin/main --issue <issue> \
  --no-parent --setup run --agent claude --model <models.implement> --prompt "/implement <issue>" --json
```

**ensure-implementer** `{issue, pr, branch, worktree}`: the ticket is in progress; make sure
someone is working on it.
- An agent `working` → nothing to do.
- An agent `blocked` or `waiting` → it needs a person (usually a permission prompt auto mode would not approve). Tell the
  human which worktree; don't escalate on GitHub.
- No agent, or only `done` ones, while the PR is still open (or there is no PR yet) → relaunch:
  `orca agent launch --agent claude --worktree name:<worktree> --model <models.implement> --prompt "/implement <issue>" --json`.
  If the worktree is gone, create it as in start-implementer (the branch already exists, so
  omit `--base-branch`).

**ensure-reviewer** `{pr, issue, sha, worktree}`: the PR head is green and unreviewed. The
reviewer stays alive and re-reviews every push itself, so usually there is nothing to do:
- An agent `working` → nothing to do; it will review `<sha>`.
- An agent `blocked` or `waiting` → tell the human which worktree.
- No agent, or only `done` ones → launch `/review <pr>` with `models.review`, in `<worktree>`:
`orca agent launch` if the worktree exists, else
`orca worktree create --name <worktree> --base-branch origin/main --pr <pr> --no-parent --agent claude --model <models.review> --prompt "/review <pr>" --json`.

**escalate** `{target, reason}`: `yarn factory escalate <target> "<reason>"`.

**check-epic** `{epic, change}`: every ticket is closed.
```
git fetch origin && git switch --detach origin/main && yarn install --immutable
yarn factory check epic <epic> --run-tests --json
```
- `pass` → final review: read the change's proposal and specs against what landed on `main`
  (`git log`, the code). If something the change promises is clearly missing, treat it like a
  `fail` for that scenario. Otherwise open the **archive PR**:
  `git switch -c archive/<change>`, `yarn openspec archive <change> --yes`, update
  `docs/architecture.md` only if the change added, replaced or removed a module, a dependency
  between modules, a part of the stack or a rule that holds across modules (most changes don't;
  never describe a feature there), and a package's file in `docs/architecture/` only if the
  change brought or removed a constraint or trap that the code doesn't show and that lint or a
  test can't enforce, commit
  `spec(<change>): archive`, push, `gh pr create` with body `Closes #<epic>` and the run command
  from the change's design. Then tell the human: the change is done, how to run it, and that
  the archive PR is theirs to merge. Their feedback goes to `/intent`.
- `fail` → if `data.gapTickets` is empty, create one gap ticket (labels `ticket`, `gap`) listing
  the `data.unproved` scenarios, add it as a sub-issue of the epic, done. If a gap ticket
  already exists, `yarn factory escalate <epic> "Epic gate failed twice: <unproved>"`.
- `pending` or `cannot-run` → report and stop.

## 4. Clean up

```
yarn factory cleanup
```

Removes the `issue-<issue>` and `reviewer-issue-<issue>` worktrees whose PR is merged and whose agents are
done. Never remove a worktree yourself (`orca worktree rm` is denied); a worktree it keeps comes
with a reason.

## 5. Report

One short summary: what you started, relaunched, escalated and cleaned up, and what is waiting
and why.
