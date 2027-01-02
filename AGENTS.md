# AGENTS.md

A tool to play wargames, built by a spec-driven software factory: specs in `openspec/` are the
truth (read `openspec/constitution.md`), code is derived from them.

Stack: TypeScript on Node 24 (type stripping: no enums, namespaces or parameter properties),
Yarn 4 workspaces, Biome, vitest. The current architecture is in
`docs/architecture.md`, and each package's constraints in `docs/architecture/<package>.md`; each
change's `design.md` adds to them.

```
yarn install          # setup
yarn check            # typecheck, lint, test, spec gate: run before pushing
yarn format           # format and safe lint fixes
yarn factory --help   # the gates; never decide pass/fail yourself
yarn openspec …       # OpenSpec CLI
```

- Requirement/scenario IDs: code cites `// req: area.slug`; test names start with `[area.slug#case]`.
- Test logic in unit tests: put it in `core` or `app/src/logic`. A browser test only proves what
  needs a browser, plus one test per requirement that the wiring works.
- Code explains itself: name things with the spec's terms. Comment only a non-obvious
  workaround, in one or two lines. No comments or doc comments that restate the code.
- Never edit `openspec/` from an implementation PR, never weaken a gate. When unsure:
  `yarn factory escalate <issue|pr> "<why>"`.
