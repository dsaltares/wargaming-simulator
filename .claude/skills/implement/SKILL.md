---
name: implement
description: Implement one factory ticket end to end - branch, code, tests carrying scenario IDs, local gates, PR with auto-merge - then stay alive fixing CI, answering review and rebasing until the PR merges or is escalated. Started by /build in the ticket's worktree; safe to re-run, it resumes.
argument-hint: "<issue number>"
---

# /implement <issue>

You own one ticket until its PR merges. Conventions: `docs/factory/conventions.md`. Caps:
`factory.config.json` → `caps`.

## 0. Resume or start

```
gh issue view <issue>
gh pr list --head "$(git branch --show-current)" --state all ; git status ; git log --oneline origin/main..HEAD
```
If a PR exists, read its reviews, comments and checks, then go to step 4. If the issue or PR
is labelled `needs-human`, stop. If commits exist without a PR, continue from step 2.

## 1. Understand

Read the ticket (`Implements:`, `Scenarios:`, acceptance criteria), the change it belongs to
(`openspec/changes/<change>/`: proposal, design, the deltas for those IDs),
`docs/architecture.md`, the file in `docs/architecture/` of each package you will touch, the
constitution, and the code you will touch. Ambiguous, contradictory or wrong spec → escalate
(`yarn factory escalate <issue> "<why>"`) and stop. Never edit `openspec/`, and never touch a
protected path (`factory.config.json` → `protectedPaths`); if the ticket can't be done
without one, escalate.

## 2. Build it

- You are on branch `ticket/<issue>-<slug>`, based on `origin/main`.
- Write the tests first, from the scenarios: each test name starts with its scenario ID,
  `it("[measure.distance#units] shows 10 cm", …)`, and asserts the scenario's THEN.
- Prove each scenario with a unit test; if its logic sits in a component, move the logic to
  `core` or `app/src/logic`. A browser test is for what only a browser shows (pointer, focus,
  layout, drawing), plus one per requirement that the wiring works. `yarn lint` enforces it.
- Implement; mark the code with `// req: <requirement-id>`.
- Follow the design. A technical choice the design doesn't cover and that matters → escalate.
- Keep functions small: lint enforces complexity and length limits; when it trips, simplify
  rather than suppress. Never add `biome-ignore`, `@ts-expect-error`, `.skip` or `.only`.

## 3. Local gates, then the PR

```
yarn check
yarn factory check pr        # uses this branch's ticket before a PR exists
```
Both must pass. Then commit (conventional commits), push, and:
```
gh pr create --title "<type>(<scope>): <summary>" --body "Closes #<issue>
Implements: …
Scenarios: …

<what changed and how to try it>"
gh pr merge --auto --squash <pr>
```

## 4. Stay alive until merged

Loop: wait for activity (`gh pr checks <pr> --watch`, then poll every few minutes:
`gh pr view <pr> --json state,mergeStateStatus,reviews,comments`), then react. Never block longer
than a few minutes on one wait, `gh event listen` included: it does not fire when the PR falls
behind main, and a conflicting PR runs no CI, so its reviewer waits on you.

- **CI red** → reproduce locally, fix, commit as `fix(ci): …`, push. At `caps.ciFixAttempts`
  fixes for the same check, escalate the PR. A failure unrelated to your diff that passes on
  rerun is flaky: rerun it (`gh run rerun <run-id> --failed`), comment
  `<!-- factory-rerun: <check> -->`; at `caps.flakyReruns`, escalate.
- **Review** → fix every `blocking:` comment; fix or answer each `nit:`; reply in each thread
  and resolve it. Push. Your reviewer re-reviews the new head once CI is green.
- **Behind main / conflicts** (`mergeStateStatus` `BEHIND` or `DIRTY`) → `git fetch && git rebase origin/main`, re-run step 3's gates,
  `git push --force-with-lease`. If you had to resolve conflicts, comment
  `<!-- factory-rebase -->`; at `caps.rebaseConflicts`, escalate.
- **Merged** → done. **Closed or `needs-human`** → stop.

Never merge with `--admin`, never remove `needs-human`, never edit a gate to make it pass.
