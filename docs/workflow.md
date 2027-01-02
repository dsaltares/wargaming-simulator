# Working with the factory

How you drive a change from idea to `main`. Formats and the review protocol agents follow are in
[`factory/conventions.md`](factory/conventions.md); what comes next is in
[`roadmap.md`](roadmap.md).

## The loop

1. **Pick the next item.** Take the top of **Now** in `docs/roadmap.md`. Keep it small: one
   change should become an epic of roughly 3–8 tickets. If it feels bigger, split it in the
   roadmap first.
2. **`/intent <idea>`** in a fresh Claude Code session on an up-to-date `main`. Expect a lot of
   questions: every ambiguity has to die here, because nothing downstream asks you. It opens a
   change PR (`spec(<change-id>): …`).
3. **Review and merge the change PR.** Read the scenarios as the acceptance tests they will
   become. It is labelled `needs-human` and `factory-pr` fails on purpose (spec PRs are yours),
   so merge it with the admin bypass.
4. **`/breakdown <change-id>`** creates the epic and its ticket sub-issues, runs the ticket gate
   and labels the epic `ready`. Skim the tickets; fix or comment before building.
5. **`/build <epic>`** in Orca. Each run is one tick: it reads GitHub, starts implementers and
   reviewers in their own worktrees, and exits. Run it again after things move, or
   `/loop /build <epic>` once you trust it. Implementation PRs auto-merge when CI and
   `factory/review` pass.
6. **Try it.** When every scenario is proved, `/build` opens the archive PR with the command that
   runs the change, and with the architecture docs updated if the modules, their rules or a
   package's constraints changed. Check out `main`, run it, then merge the archive PR yourself.
7. **Feedback** goes into the next `/intent` (bugs, behaviour changes, new ideas), and into the
   roadmap.

## When something needs you

- **`needs-human` label** on an issue or PR: an agent escalated, with the reason in a comment.
  Automation skips it until you resolve it and remove the label.
- **Permission prompts** in agent sessions: agents run in Claude's auto mode
  (`.claude/settings.json` → `defaultMode`), so a prompt means the classifier blocked something.
  If the command is safe and recurring, add it to the allow list. That PR touches a protected
  path, so you merge it.
- **Factory bugs** (a gate is wrong, a skill misbehaves): fix them on a branch like any other
  change. Protected paths make it a PR you merge; never weaken a gate to get work through.

## Useful commands

```sh
yarn factory status <epic>   # requirements defined / implemented / proved
yarn factory next <epic>     # what the next /build tick would do, without doing it
yarn factory ready <epic>    # tickets that can start now
```
