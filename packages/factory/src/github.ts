import { execFileSync } from "node:child_process";
import { CannotRun } from "./result.ts";

// GitHub is the factory's state machine. Everything goes through the `gh` CLI, so
// authentication is whatever `gh auth` already has, locally and in CI (GH_TOKEN).

export interface Issue {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  /** `completed`, `not_planned`, `reopened` or null. */
  stateReason: string | null;
  labels: string[];
}

export interface Review {
  body: string;
  state: string;
}

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  state: "open" | "closed" | "merged";
  headRefName: string;
  headSha: string;
  labels: string[];
  commits: number;
  reviews: Review[];
}

export interface CommitStatus {
  context: string;
  state: "error" | "failure" | "pending" | "success";
}

export interface CheckRun {
  /** GitHub's check run ID: a later run of the same check has a larger one. */
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
}

export interface GitHub {
  /** `owner/name`. */
  readonly repo: string;
  issue(number: number): Issue;
  subIssues(number: number): Issue[];
  /** Issues that block this one (GitHub's native "blocked by" dependencies). */
  blockedBy(number: number): Issue[];
  searchIssues(labels: string[], state: "open" | "closed" | "all"): Issue[];
  pullRequest(number: number): PullRequest;
  openPullRequests(): PullRequest[];
  pullRequestFiles(number: number): string[];
  /** The open PR whose head is this branch, if any. */
  pullRequestForBranch(branch: string): PullRequest | undefined;
  /** Every PR, open, closed or merged, whose head is this branch; newest first. */
  pullRequestsForBranch(branch: string): PullRequest[];
  statuses(sha: string): CommitStatus[];
  checkRuns(sha: string): CheckRun[];
  addLabels(number: number, labels: string[]): void;
  comment(number: number, body: string): void;
}

interface RawIssue {
  number: number;
  title: string;
  body: string | null;
  state: string;
  state_reason?: string | null;
  labels: ({ name: string } | string)[];
  pull_request?: unknown;
}

function toIssue(raw: RawIssue): Issue {
  return {
    number: raw.number,
    title: raw.title,
    body: raw.body ?? "",
    state: raw.state === "closed" ? "closed" : "open",
    stateReason: raw.state_reason ?? null,
    labels: raw.labels.map((l) => (typeof l === "string" ? l : l.name)),
  };
}

interface RawPr {
  number: number;
  title: string;
  body: string | null;
  state: string;
  headRefName: string;
  headRefOid: string;
  labels: { name: string }[];
  commits: unknown[];
  reviews: { body: string; state: string }[];
}

const PR_FIELDS = "number,title,body,state,headRefName,headRefOid,labels,commits,reviews";

function toPr(raw: RawPr): PullRequest {
  return {
    number: raw.number,
    title: raw.title,
    body: raw.body ?? "",
    state: raw.state.toLowerCase() as PullRequest["state"],
    headRefName: raw.headRefName,
    headSha: raw.headRefOid,
    labels: raw.labels.map((l) => l.name),
    commits: raw.commits.length,
    reviews: raw.reviews.map((r) => ({ body: r.body, state: r.state })),
  };
}

export class GhCli implements GitHub {
  private readonly cwd: string;
  private repoName: string | undefined;

  constructor(cwd: string, repo?: string) {
    this.cwd = cwd;
    this.repoName = repo;
  }

  private gh(args: string[], input?: string): string {
    try {
      return execFileSync("gh", args, {
        cwd: this.cwd,
        encoding: "utf8",
        input,
        stdio: ["pipe", "pipe", "pipe"],
        maxBuffer: 64 * 1024 * 1024,
      });
    } catch (error) {
      const e = error as { stderr?: string; message: string };
      throw new CannotRun(
        `gh ${args.slice(0, 3).join(" ")} failed: ${e.stderr?.trim() || e.message}`,
        { cause: error },
      );
    }
  }

  private json<T>(args: string[]): T {
    return JSON.parse(this.gh(args)) as T;
  }

  /** `gh api --paginate` prints one JSON array per page; join them. */
  private paginated<T>(path: string): T[] {
    const out = this.gh(["api", "--paginate", "--slurp", path]);
    return (JSON.parse(out) as T[][]).flat();
  }

  get repo(): string {
    if (!this.repoName) {
      this.repoName = this.json<{ nameWithOwner: string }>([
        "repo",
        "view",
        "--json",
        "nameWithOwner",
      ]).nameWithOwner;
    }
    return this.repoName;
  }

  issue(number: number): Issue {
    return toIssue(this.json<RawIssue>(["api", `repos/${this.repo}/issues/${number}`]));
  }

  subIssues(number: number): Issue[] {
    return this.paginated<RawIssue>(
      `repos/${this.repo}/issues/${number}/sub_issues?per_page=100`,
    ).map(toIssue);
  }

  blockedBy(number: number): Issue[] {
    return this.paginated<RawIssue>(
      `repos/${this.repo}/issues/${number}/dependencies/blocked_by?per_page=100`,
    ).map(toIssue);
  }

  searchIssues(labels: string[], state: "open" | "closed" | "all"): Issue[] {
    const query = new URLSearchParams({ state, labels: labels.join(","), per_page: "100" });
    return this.paginated<RawIssue>(`repos/${this.repo}/issues?${query}`)
      .filter((i) => i.pull_request === undefined)
      .map(toIssue);
  }

  pullRequest(number: number): PullRequest {
    return toPr(
      this.json<RawPr>(["pr", "view", String(number), "--repo", this.repo, "--json", PR_FIELDS]),
    );
  }

  openPullRequests(): PullRequest[] {
    // Listing with commits and reviews exceeds GitHub's GraphQL node limit at any useful
    // --limit, so list numbers only and fetch each open PR in full.
    return this.json<{ number: number }[]>([
      "pr",
      "list",
      "--repo",
      this.repo,
      "--state",
      "open",
      "--limit",
      "200",
      "--json",
      "number",
    ]).map((pr) => this.pullRequest(pr.number));
  }

  pullRequestFiles(number: number): string[] {
    return this.paginated<{ filename: string; previous_filename?: string }>(
      `repos/${this.repo}/pulls/${number}/files?per_page=100`,
    ).flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename]));
  }

  pullRequestForBranch(branch: string): PullRequest | undefined {
    const prs = this.json<RawPr[]>([
      "pr",
      "list",
      "--repo",
      this.repo,
      "--head",
      branch,
      "--state",
      "open",
      "--json",
      PR_FIELDS,
    ]);
    return prs[0] ? toPr(prs[0]) : undefined;
  }

  pullRequestsForBranch(branch: string): PullRequest[] {
    return this.json<RawPr[]>([
      "pr",
      "list",
      "--repo",
      this.repo,
      "--head",
      branch,
      "--state",
      "all",
      "--json",
      PR_FIELDS,
    ]).map(toPr);
  }

  statuses(sha: string): CommitStatus[] {
    // The combined status keeps only the latest status per context.
    const combined = this.json<{ statuses: CommitStatus[] }>([
      "api",
      `repos/${this.repo}/commits/${sha}/status`,
    ]);
    return combined.statuses.map((s) => ({ context: s.context, state: s.state }));
  }

  checkRuns(sha: string): CheckRun[] {
    const pages = this.json<{ check_runs: CheckRun[] }[]>([
      "api",
      "--paginate",
      "--slurp",
      `repos/${this.repo}/commits/${sha}/check-runs?per_page=100`,
    ]);
    return pages
      .flatMap((p) => p.check_runs)
      .map((c) => ({ id: c.id, name: c.name, status: c.status, conclusion: c.conclusion }));
  }

  addLabels(number: number, labels: string[]): void {
    this.gh([
      "api",
      "--method",
      "POST",
      `repos/${this.repo}/issues/${number}/labels`,
      ...labels.flatMap((l) => ["-f", `labels[]=${l}`]),
    ]);
  }

  comment(number: number, body: string): void {
    this.gh(
      ["api", "--method", "POST", `repos/${this.repo}/issues/${number}/comments`, "-F", "body=@-"],
      body,
    );
  }
}
