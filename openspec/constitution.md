# Constitution

Project-wide principles. Every spec, design and PR is checked against them: by the spec
reviewer in `/intent`, by the breakdown critic, and by the PR reviewer. Changing this file
is a protected change: a human merges it.

1. **One command.** Any branch runs end to end locally with one documented command, from a
   fresh checkout. There are no preview deployments, so this is how changes get tried.
   Each change's `design.md` says what the command is; the README always has the current one.

2. **Specs are the truth.** Behaviour lives in `openspec/specs/`. Code is derived from it.
   When code and spec disagree, the code is wrong or the spec goes back through `/intent`.
   Implementation PRs never edit `openspec/`.

3. **Every scenario is proved.** Each scenario has at least one automated test whose name
   starts with the scenario's ID, and that test passes on `main`.

4. **IDs are forever.** Requirement and scenario IDs never change and are never reused.

5. **No guessing.** Ambiguity is resolved by a human, not by an agent. Unresolved questions
   are written as `[NEEDS CLARIFICATION: …]` in specs, or escalated with `needs-human`.

6. **Gates are mechanical.** Pass or fail comes from `yarn factory …`, CI and GitHub, never
   from a prompt. Agents cannot weaken their own gates: the factory, CI, skills, settings
   and this constitution are protected paths.

7. **Small, reviewable steps.** A ticket is one agent's work: one PR, reviewable in one
   sitting.
