---
name: breakdown
description: Break an approved (merged) OpenSpec change into a GitHub epic with ticket sub-issues and blocked-by dependencies, then run the ticket gate and label the epic ready. Use after a change PR is merged.
argument-hint: "<change-id>"
---

# /breakdown <change-id>

Turn one approved change into an epic that `/build` can drive unattended. Read
`docs/factory/conventions.md` for the exact issue formats and labels.

## 1. Load the change

```
git fetch origin && git switch --detach origin/main
yarn openspec show <change-id> --type change
```

Read `docs/architecture.md`, the files in `docs/architecture/` of the packages the change touches,
then `proposal.md`, `design.md` and every delta in `openspec/changes/<change-id>/`. The change
must be on `main` (merged). If any decision an implementer would need is missing from the
design, or a scenario is ambiguous, do not guess:
`yarn factory escalate <change PR or epic> "<what is unclear>"` and stop.

## 2. Plan the tickets

- A ticket is one agent's work: one PR, reviewable in one sitting.
- Every scenario of every ADDED or MODIFIED requirement goes on exactly one ticket, together
  with its requirement under `Implements:`.
- Scaffolding the design calls for (workspace, tooling, the one run command) is the first
  ticket; early tickets are mostly serial.
- Order with dependencies, not prose. Prefer a graph that lets tickets run in parallel later.

## 3. Create them

If an epic for this change already exists (`gh issue list --label epic --search "Change: <change-id>"`),
update it instead of creating a second one.

```
gh issue create --title "<change-id>: <summary>" --label epic --body-file <file>
gh issue create --title "<ticket title>" --label ticket --body-file <file>
# attach as sub-issue (needs the ticket's numeric id, not its number):
gh api repos/{owner}/{repo}/issues/<epic>/sub_issues -X POST -F sub_issue_id=$(gh api repos/{owner}/{repo}/issues/<ticket> --jq .id)
# ticket B is blocked by ticket A:
gh api repos/{owner}/{repo}/issues/<B>/dependencies/blocked_by -X POST -F issue_id=$(gh api repos/{owner}/{repo}/issues/<A> --jq .id)
```

## 4. Gate

1. `yarn factory check tickets <epic>`: fix findings until it passes.
2. Critic pass: re-read the change and the tickets as a skeptic. Is any work missing (setup,
   docs, the run command, error paths)? Is any ticket too large for one sitting? Fix and re-run
   the gate.
3. `gh issue edit <epic> --add-label ready` and report the epic URL. The human (or a schedule)
   then runs `/build <epic>`.
