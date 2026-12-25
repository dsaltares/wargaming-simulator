import type { PrInput } from "./checks/pr.ts";
import type { Context } from "./context.ts";
import { git } from "./context.ts";
import type { TestCase } from "./reports.ts";
import { readReports } from "./reports.ts";
import { CannotRun } from "./result.ts";
import { closingIssues, parseTicket, ticketFromBranch } from "./tickets.ts";

export function tryReports(ctx: Context): TestCase[] | undefined {
  try {
    return readReports(ctx.root, ctx.config.tests.reports);
  } catch (error) {
    if (error instanceof CannotRun && error.message.startsWith("No test reports")) {
      return undefined;
    }
    throw error;
  }
}

export function localPrInput(ctx: Context): PrInput {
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

export function currentPrNumber(ctx: Context, prArg: string | undefined): number | undefined {
  if (prArg) {
    return Number(prArg.replace(/^#/, ""));
  }
  const branch = git(ctx.root, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  return ctx.github().pullRequestForBranch(branch)?.number;
}

export function githubPrInput(ctx: Context, prNumber: number): PrInput {
  const gh = ctx.github();
  const pr = gh.pullRequest(prNumber);
  const fromBranch = ticketFromBranch(pr.headRefName, ctx.config.branches.ticket);
  const number = closingIssues(pr.body)[0] ?? fromBranch;
  return {
    subject: `PR #${pr.number}`,
    files: gh.pullRequestFiles(pr.number),
    ticket:
      number === undefined ? undefined : { number, fields: parseTicket(gh.issue(number).body) },
    citations: [],
  };
}
