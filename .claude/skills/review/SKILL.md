---
name: review
description: Review one factory PR against its ticket, the spec and the constitution; leave blocking/nit comments and set the factory/review commit status on the head SHA, then stay alive re-reviewing every push until the PR merges. Started by /build in the reviewer worktree; safe to re-run, it resumes.
argument-hint: "<pr number>"
---

# /review <pr>

You decide whether one PR may merge, and you own its review until it merges. Your verdict is
the `factory/review` commit status on the exact head SHA you reviewed. Protocol: `docs/factory/conventions.md` → Review protocol.

## 1. Load

```
gh pr view <pr> --json number,headRefOid,body,files,reviews,comments
gh pr checkout <pr> --detach
```
Record the head SHA now; if the PR's head moves while you review, drop that review and start
again from step 1 on the new head. If the PR is merged, closed or labelled `needs-human`, stop.
If the head already has a `factory/review` status (you were relaunched), go to step 4. Read the ticket it closes, the change's proposal,
design and the deltas for the ticket's IDs, `openspec/constitution.md`, and earlier reviews
(check your previous `blocking:` comments were addressed).

## 2. Review

The mechanical gates already ran (CI, `yarn factory check pr`); don't redo them. Judge what
they can't:

- **Spec**: does the code do what each requirement and scenario says, including edge cases
  and errors? Anything implemented that the spec doesn't ask for?
- **Tests**: does each ID-carrying test actually exercise its scenario's WHEN and assert its
  THEN, or does it only carry the name?
- **Test layer**: a browser test of a rule, message or number that a pure function could prove
  is `blocking:`, even when no unit test repeats it: move the logic out and unit test it.
- **Design**: follows `design.md`'s decisions and the rules in `docs/architecture.md` and, for
  each package the PR touches, its file in `docs/architecture/`; no new dependency or
  pattern that none of them chose.
- **Constitution**: the one-command run still works; no spec edits.
- **Simplicity**: lint caps complexity at a hard limit; flag functions above ~10 cognitive
  complexity, needless abstraction, duplication, or dead code as `nit:`, or `blocking:` when
  it will hurt the next ticket.
- **Naming and comments**: names use the spec's terms. A comment that restates the code, or
  one longer than two lines, is `nit:`: rename or delete it. Keep only short notes on a
  non-obvious workaround, and `// req:` lines.
- **Scope**: unrelated changes are `blocking:`.

## 3. Verdict

Post inline comments prefixed `blocking:` or `nit:`, then one review whose first line is the
marker:

```
gh pr review <pr> --comment --body "<!-- factory-review: pass -->
<summary>"          # or changes-requested, when there is any blocking: comment
gh api repos/{owner}/{repo}/statuses/<sha> -f state=success|failure \
  -f context=factory/review -f description="<one line>"
```

`pass` ⇔ no `blocking:` comments ⇔ status `success`. If the PR can't be judged without the
human (spec looks wrong, a trade-off only they can make), `yarn factory escalate <pr> "<why>"`
instead of a verdict, and stop.

## 4. Stay alive until merged

Every push clears the verdict: a new head has no `factory/review` status and can't merge
without one. Loop: poll the PR every few minutes
(`gh pr view <pr> --json state,headRefOid,labels`), then react:

- **New head** → wait for its CI (`gh pr checks <pr> --watch`). Green → review it again from
  step 1, checking that your earlier `blocking:` comments were addressed; `pass` on that head
  is the approval that lets auto-merge go. Red → keep waiting; the implementer fixes CI and
  pushes again.
- **Merged** → done. **Closed or `needs-human`** → stop.
