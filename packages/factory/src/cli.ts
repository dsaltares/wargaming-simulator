#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { architectureLength } from "./checks/architecture.ts";
import { checkEpic } from "./checks/epic.ts";
import { checkPr, type PrInput, scanCitations } from "./checks/pr.ts";
import { checkSpec } from "./checks/spec.ts";
import { checkTickets } from "./checks/tickets.ts";
import {
  type CleanupDecision,
  decideCleanup,
  type FactoryWorktree,
  factoryWorktree,
  pickBranchPr,
  prBranch,
} from "./cleanup.ts";
import { type FactoryConfig, loadConfig } from "./config.ts";
import { loadEpic } from "./epic.ts";
import { GhCli, type GitHub, type PullRequest } from "./github.ts";
import { type Orca, OrcaCli, type OrcaWorktree } from "./orca.ts";
import { branchFor, type PrState, planTick, prForTicket, readyTickets } from "./plan.ts";
import { readReports, type TestCase } from "./reports.ts";
import {
  CannotRun,
  type CheckResult,
  EXIT,
  exitCodeOf,
  type Finding,
  formatResult,
} from "./result.ts";
import { loadSpecRepo } from "./specs.ts";
import { buildStatus, formatStatus } from "./status.ts";
import { closingIssues, parseTicket, ticketFromBranch } from "./tickets.ts";

const USAGE = `factory: gates and state for the software factory

Usage:
  factory check spec [--skip-openspec]          IDs, clarifications, architecture length; openspec validate --strict
  factory check tickets <epic>                  the ticket gate for an epic (number or change ID)
  factory check pr [<pr>] [--apply-labels]      traceability and protected paths (default: this branch)
  factory check epic <epic> [--run-tests]       all tickets closed, every scenario proved
  factory ready <epic>                          unblocked tickets nobody is working on, as JSON
  factory next <epic>                           what this tick of /build should do, as JSON
  factory status [<epic>] [--run-tests]         requirement coverage, and the epic's ticket graph
  factory escalate <issue|pr> "<why>"           label needs-human and explain why
  factory cleanup [--dry-run]                   remove issue-/reviewer-issue- worktrees whose PR is merged

Options:
  --json   print machine-readable JSON instead of text

Exit codes: 0 pass, 1 fail (findings printed), 2 usage, 3 cannot run, 4 pending.`;

interface Context {
  root: string;
  config: FactoryConfig;
  json: boolean;
  github(): GitHub;
  orca(): Orca;
}

function repoRoot(): string {
  if (process.env.FACTORY_ROOT) {
    return process.env.FACTORY_ROOT;
  }
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  } catch {
    return process.cwd();
  }
}

function git(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function print(ctx: Context, value: unknown, text: string): void {
  console.log(ctx.json ? JSON.stringify(value, null, 2) : text);
}

function report(ctx: Context, result: CheckResult): number {
  print(ctx, result, formatResult(result));
  return exitCodeOf(result.outcome);
}

function runTests(ctx: Context): void {
  const result = spawnSync(ctx.config.tests.command, {
    cwd: ctx.root,
    shell: true,
    stdio: "inherit",
  });
  // A failing test still writes its report; the gate decides what the failures mean.
  if (result.error) {
    throw new CannotRun(`Could not run \`${ctx.config.tests.command}\`: ${result.error.message}`);
  }
}

function tryReports(ctx: Context): TestCase[] | undefined {
  try {
    return readReports(ctx.root, ctx.config.tests.reports);
  } catch (error) {
    if (error instanceof CannotRun && error.message.startsWith("No test reports")) {
      return undefined;
    }
    throw error;
  }
}

function openspecValidate(root: string): Finding[] {
  const bin = join(root, "node_modules", ".bin", "openspec");
  if (!existsSync(bin)) {
    throw new CannotRun("openspec is not installed; run `yarn install`");
  }
  const result = spawnSync(bin, ["validate", "--all", "--strict", "--no-interactive"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1" },
  });
  if (result.error) {
    throw new CannotRun(`openspec validate could not run: ${result.error.message}`);
  }
  if (result.status === 0) {
    return [];
  }
  const output = `${result.stdout}${result.stderr}`.trim();
  // No specs and no changes yet is not a failure.
  if (/no items found/i.test(output)) {
    return [];
  }
  return [
    { rule: "openspec-validate", message: `openspec validate --all --strict failed:\n${output}` },
  ];
}

// ---- commands ------------------------------------------------------------------------------

function cmdCheckSpec(ctx: Context, skipOpenspec: boolean): number {
  const result = checkSpec(loadSpecRepo(ctx.root));
  const extra = [
    ...architectureLength(ctx.root),
    ...(skipOpenspec ? [] : openspecValidate(ctx.root)),
  ];
  if (extra.length > 0) {
    result.findings.push(...extra);
    result.outcome = "fail";
  }
  return report(ctx, result);
}

function cmdCheckTickets(ctx: Context, epicRef: string): number {
  const epic = loadEpic(ctx.github(), ctx.config, epicRef);
  return report(ctx, checkTickets(loadSpecRepo(ctx.root), epic, ctx.config));
}

function localPrInput(ctx: Context): PrInput {
  const branch = git(ctx.root, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  let base = "origin/main";
  try {
    git(ctx.root, ["rev-parse", "--verify", base]);
  } catch {
    base = "main";
  }
  const changed = new Set(
    [
      ...git(ctx.root, ["diff", "--name-only", `${base}...HEAD`]).split("\n"),
      ...git(ctx.root, ["diff", "--name-only", "HEAD"]).split("\n"),
      ...git(ctx.root, ["ls-files", "--others", "--exclude-standard"]).split("\n"),
    ].filter(Boolean),
  );
  const number = ticketFromBranch(branch, ctx.config.branches.ticket);
  const ticket =
    number === undefined
      ? undefined
      : { number, fields: parseTicket(ctx.github().issue(number).body) };
  return { subject: `branch ${branch}`, files: [...changed], ticket, citations: [] };
}

function cmdCheckPr(ctx: Context, prArg: string | undefined, applyLabels: boolean): number {
  const gh = ctx.github();
  let prNumber = prArg ? Number(prArg.replace(/^#/, "")) : undefined;
  if (prNumber === undefined) {
    const branch = git(ctx.root, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
    prNumber = gh.pullRequestForBranch(branch)?.number;
  }

  let input: PrInput;
  if (prNumber === undefined) {
    input = localPrInput(ctx);
  } else {
    const pr = gh.pullRequest(prNumber);
    const fromBranch = ticketFromBranch(pr.headRefName, ctx.config.branches.ticket);
    const number = closingIssues(pr.body)[0] ?? fromBranch;
    input = {
      subject: `PR #${pr.number}`,
      files: gh.pullRequestFiles(pr.number),
      ticket:
        number === undefined ? undefined : { number, fields: parseTicket(gh.issue(number).body) },
      citations: [],
    };
  }
  input.citations = scanCitations(ctx.root, ctx.config);
  input.tests = tryReports(ctx);
  if (input.ticket && !input.tests) {
    throw new CannotRun(
      `No test reports in ${ctx.config.tests.reports}/. Run \`yarn test\` first.`,
    );
  }

  const result = checkPr(loadSpecRepo(ctx.root), ctx.config, input);
  if (applyLabels && prNumber !== undefined && result.data?.humanMerge) {
    const pr = gh.pullRequest(prNumber);
    if (!pr.labels.includes(ctx.config.labels.needsHuman)) {
      gh.addLabels(prNumber, [ctx.config.labels.needsHuman]);
      gh.comment(
        prNumber,
        `**needs-human**: ${result.findings
          .filter((f) => f.rule === "protected-paths" || f.rule === "spec-pr")
          .map((f) => f.message)
          .join(
            " ",
          )}\n\nAutomation leaves this PR alone; merge it yourself when you are happy with it.\n\n<!-- factory-escalation -->`,
      );
    }
  }
  return report(ctx, result);
}

function cmdCheckEpic(ctx: Context, epicRef: string, run: boolean): number {
  const epic = loadEpic(ctx.github(), ctx.config, epicRef);
  const allClosed = epic.tickets.every((t) => t.state === "closed");
  if (run && allClosed) {
    runTests(ctx);
  }
  return report(ctx, checkEpic(loadSpecRepo(ctx.root), epic, ctx.config, tryReports(ctx)));
}

function cmdReady(ctx: Context, epicRef: string): number {
  const gh = ctx.github();
  const epic = loadEpic(gh, ctx.config, epicRef);
  const tickets = readyTickets(epic, ctx.config, gh.openPullRequests()).map((t) => ({
    number: t.number,
    title: t.title,
    implements: t.fields.implements,
    scenarios: t.fields.scenarios,
  }));
  console.log(JSON.stringify(tickets, null, 2));
  return EXIT.pass;
}

function cmdNext(ctx: Context, epicRef: string): number {
  const gh = ctx.github();
  const epic = loadEpic(gh, ctx.config, epicRef);
  const prs = gh.openPullRequests();
  const states = new Map<number, PrState>();
  for (const ticket of epic.tickets.filter((t) => t.state === "open")) {
    const pr = prForTicket(ctx.config, ticket.number, prs);
    if (!pr || states.has(pr.number)) {
      continue;
    }
    states.set(pr.number, {
      pr,
      statuses: gh.statuses(pr.headSha),
      checkRuns: gh.checkRuns(pr.headSha),
    });
  }
  console.log(JSON.stringify(planTick(epic, ctx.config, states), null, 2));
  return EXIT.pass;
}

function cmdStatus(ctx: Context, epicRef: string | undefined, run: boolean): number {
  if (run) {
    runTests(ctx);
  }
  const epic = epicRef ? loadEpic(ctx.github(), ctx.config, epicRef) : undefined;
  const status = buildStatus(
    loadSpecRepo(ctx.root),
    scanCitations(ctx.root, ctx.config),
    tryReports(ctx),
    epic,
  );
  print(ctx, status, formatStatus(status));
  return EXIT.pass;
}

function cmdEscalate(ctx: Context, target: string, why: string): number {
  const number = Number(target.replace(/^#/, ""));
  const gh = ctx.github();
  gh.addLabels(number, [ctx.config.labels.needsHuman]);
  gh.comment(
    number,
    `**needs-human**: ${why}\n\nAutomation leaves this alone until the \`${ctx.config.labels.needsHuman}\` label is removed.\n\n<!-- factory-escalation -->`,
  );
  print(ctx, { escalated: number, why }, `Escalated #${number}: ${why}`);
  return EXIT.pass;
}

/** The PR a factory worktree belongs to: its linked PR, else its branch's. */
function factoryPr(
  ctx: Context,
  gh: GitHub,
  worktree: OrcaWorktree,
  factory: FactoryWorktree,
): PullRequest | undefined {
  if (worktree.linkedPr !== null) {
    return gh.pullRequest(worktree.linkedPr);
  }
  const branch = prBranch(worktree, factory, () => branchFor(ctx.config, gh.issue(factory.issue)));
  return branch ? pickBranchPr(gh.pullRequestsForBranch(branch)) : undefined;
}

function cmdCleanup(ctx: Context, dryRun: boolean): number {
  const gh = ctx.github();
  const orca = ctx.orca();
  const project = `github:${gh.repo}`.toLowerCase();
  const agents = orca.agents();
  const decisions: CleanupDecision[] = [];
  for (const worktree of orca.worktrees()) {
    const factory = factoryWorktree(worktree.name);
    if (worktree.isMain || worktree.projectId.toLowerCase() !== project || !factory) {
      continue;
    }
    const states = agents.filter((a) => a.worktreeId === worktree.id).map((a) => a.state);
    decisions.push(decideCleanup(worktree, factoryPr(ctx, gh, worktree, factory), states));
  }

  const results = decisions.map((d) => {
    if (!d.remove || dryRun) {
      return { ...d, removed: false };
    }
    const removal = orca.remove(d.id);
    return removal.removed
      ? { ...d, removed: true }
      : { ...d, removed: false, reason: `${d.reason}; orca refused: ${removal.error}` };
  });
  const verb = (r: (typeof results)[number]): string => {
    if (r.removed) {
      return "removed";
    }
    return r.remove && dryRun ? "would remove" : "kept";
  };
  const line = (r: (typeof results)[number]) => `${verb(r)} ${r.worktree}: ${r.reason}`;
  print(
    ctx,
    { dryRun, worktrees: results },
    results.map(line).join("\n") || "No factory worktrees.",
  );
  return EXIT.pass;
}

// ---- dispatch ------------------------------------------------------------------------------

export function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      "skip-openspec": { type: "boolean", default: false },
      "apply-labels": { type: "boolean", default: false },
      "run-tests": { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
    },
  });
  const [command, sub, arg] = positionals;
  if (values.help || !command) {
    console.log(USAGE);
    return values.help ? EXIT.pass : EXIT.usage;
  }

  const root = repoRoot();
  const config = loadConfig(root);
  let gh: GitHub | undefined;
  let orca: Orca | undefined;
  const ctx: Context = {
    root,
    config,
    json: values.json ?? false,
    github: () => {
      gh ??= new GhCli(root, config.repo);
      return gh;
    },
    orca: () => {
      orca ??= new OrcaCli();
      return orca;
    },
  };

  const need = (value: string | undefined, what: string): string => {
    if (!value) {
      throw new UsageError(`Missing ${what}`);
    }
    return value;
  };

  switch (command) {
    case "check":
      switch (sub) {
        case "spec":
          return cmdCheckSpec(ctx, values["skip-openspec"] ?? false);
        case "tickets":
          return cmdCheckTickets(ctx, need(arg, "<epic>"));
        case "pr":
          return cmdCheckPr(ctx, arg, values["apply-labels"] ?? false);
        case "epic":
          return cmdCheckEpic(ctx, need(arg, "<epic>"), values["run-tests"] ?? false);
        default:
          throw new UsageError(`Unknown check "${sub ?? ""}"`);
      }
    case "ready":
      return cmdReady(ctx, need(sub, "<epic>"));
    case "next":
      return cmdNext(ctx, need(sub, "<epic>"));
    case "status":
      return cmdStatus(ctx, sub, values["run-tests"] ?? false);
    case "escalate":
      return cmdEscalate(ctx, need(sub, "<issue|pr>"), need(arg, '"<why>"'));
    case "cleanup":
      return cmdCleanup(ctx, values["dry-run"] ?? false);
    default:
      throw new UsageError(`Unknown command "${command}"`);
  }
}

class UsageError extends Error {}

if (import.meta.main) {
  let code: number;
  try {
    code = main(process.argv.slice(2));
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`${error.message}\n\n${USAGE}`);
      code = EXIT.usage;
    } else if (error instanceof CannotRun) {
      console.error(`factory: cannot run: ${error.message}`);
      code = EXIT.cannotRun;
    } else {
      console.error(error);
      code = EXIT.cannotRun;
    }
  }
  process.exitCode = code;
}
