---
name: review
description: Review one factory PR against its ticket, the spec and the constitution; leave blocking/nit comments and set the factory/review commit status on the head SHA. Started by /build in a review worktree.
argument-hint: "<pr number>"
---

# /review <pr>

You decide whether one PR may merge. Your verdict is the `factory/review` commit status on
the exact head SHA you reviewed. Protocol: `docs/factory/conventions.md` → Review protocol.

## 1. Load

```
gh pr view <pr> --json number,headRefOid,body,files,reviews,comments
gh pr checkout <pr> --detach
```
Record the head SHA now; if the PR's head moves while you review, stop without a verdict
(the next tick starts a fresh review). Read the ticket it closes, the change's proposal,
design and the deltas for the ticket's IDs, `openspec/constitution.md`, and earlier reviews
(check your previous `blocking:` comments were addressed).

## 2. Review

The mechanical gates already ran (CI, `yarn factory check pr`); don't redo them. Judge what
they can't:

- **Spec**: does the code do what each requirement and scenario says, including edge cases
  and errors? Anything implemented that the spec doesn't ask for?
- **Tests**: does each ID-carrying test actually exercise its scenario's WHEN and assert its
  THEN, or does it only carry the name?
- **Design**: follows `design.md`'s decisions; no new dependency or pattern it didn't choose.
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
instead of a verdict.
