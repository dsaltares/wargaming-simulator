import { parseIdList } from "./ids.ts";

// The structured fields at the top of epic and ticket bodies (see .github/ISSUE_TEMPLATE):
//
//   Change: add-measuring
//   Implements: measure.distance
//   Scenarios: measure.distance#units, measure.distance#imperial
//
// followed by free text with an `## Acceptance criteria` section.

export interface TicketFields {
  change: string | undefined;
  implements: string[];
  scenarios: string[];
  acceptanceCriteria: string[];
}

function field(body: string, name: string): string | undefined {
  const re = new RegExp(`^\\s*(?:\\*\\*)?${name}:(?:\\*\\*)?\\s*(.*)$`, "im");
  const value = re.exec(body)?.[1]?.trim();
  return value === undefined || value === "" ? undefined : value;
}

function section(body: string, heading: string): string[] {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^#{2,3}\\s+${heading}\\s*$`, "i").test(l));
  if (start === -1) {
    return [];
  }
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,3}\s/.test(line)) {
      break;
    }
    const item = line.replace(/^\s*[-*]\s+(\[[ xX]\]\s+)?/, "").trim();
    if (item && !item.startsWith("<!--")) {
      out.push(item);
    }
  }
  return out;
}

export function parseTicket(body: string | null | undefined): TicketFields {
  const text = body ?? "";
  return {
    change: field(text, "Change")?.replace(/`/g, ""),
    implements: parseIdList(field(text, "Implements") ?? ""),
    scenarios: parseIdList(field(text, "Scenarios") ?? ""),
    acceptanceCriteria: section(text, "Acceptance criteria"),
  };
}

/** Issue numbers a PR body closes: `Closes #12`, `fixes #3`, `Resolves owner/repo#4` is ignored. */
export function closingIssues(body: string | null | undefined): number[] {
  const out = new Set<number>();
  for (const m of (body ?? "").matchAll(
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)/gi,
  )) {
    out.add(Number(m[1]));
  }
  return [...out];
}

/** The ticket number in an implementation branch name: `ticket/42-measure-distance` → 42. */
export function ticketFromBranch(branch: string, prefix: string): number | undefined {
  if (!branch.startsWith(prefix)) {
    return undefined;
  }
  const n = /^(\d+)/.exec(branch.slice(prefix.length))?.[1];
  return n === undefined ? undefined : Number(n);
}

export function slugify(text: string, max = 40): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
}
