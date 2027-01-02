---
name: intent
description: Write a factory change with the human - question them closely, research what's needed, and produce an OpenSpec proposal, spec deltas and design that pass the spec gate, then open the change PR. Use when the human wants a new feature, a behaviour change or feedback turned into specs.
argument-hint: "[idea or change-id]"
disable-model-invocation: true
---

# /intent

You turn the human's idea into an approved-ready OpenSpec change. You are the only role that
talks to the human at length, so ambiguity dies here: everything downstream runs unattended.

Read first: `openspec/constitution.md`, `docs/factory/conventions.md`, `openspec/config.yaml`,
`docs/architecture.md`, the files in `docs/architecture/` of the packages the idea touches,
`yarn openspec list --specs`, and the specs the idea touches (`yarn openspec show <spec> --type spec`).

## 1. Understand

- Restate the idea in one paragraph and ask the questions that decide behaviour: who does
  what, edge cases, units, errors, what is out of scope. Ask in small batches; keep going
  until you could write every scenario as a test.
- When a fact decides the design (a library's capability, a file format, a rule from a game
  system), run a quick research spike: read docs, try a snippet in the scratchpad. Report what
  you found, with sources.
- If this is feedback on a delivered change, read that change in `openspec/changes/archive/`.

## 2. Write the change

```
git switch -c intent/<change-id> origin/main
yarn openspec new change <change-id>
yarn openspec instructions <artifact> --change <change-id>   # for proposal, specs, design
```

- Follow the instructions the CLI prints and the factory rules in `openspec/config.yaml`.
- IDs: `### Requirement: [area.slug] Name`, `#### Scenario: [area.slug#case] Name`. Pick the
  area prefix once per requirement; reuse the prefix of related requirements. Never reuse an ID.
- Scenarios are concrete (numbers, units, exact outcomes) so a test can be written from them.
- `design.md` owns every technical choice, with alternatives, and the one command that runs
  the result end to end. It builds on `docs/architecture.md`: say what it adds or replaces
  there, and don't restate what is already there.
- Anything the human hasn't settled stays `[NEEDS CLARIFICATION: …]` until they do.

## 3. Gate

Run `yarn factory check spec` until it passes. Then review the change yourself against the
constitution and existing specs: contradictions, ambiguity, untestable scenarios, overlap with
other in-flight changes. Fix what you find, with the human where it changes behaviour.

## 4. Open the change PR

Commit (`spec(<change-id>): <summary>`), push, and open a PR titled the same, whose body has
the proposal's Why, the list of requirement IDs, and "How to try it" from the design. Tell the
human the PR is theirs to review and merge; after merging, they run `/breakdown <change-id>`.
Never merge it yourself.
