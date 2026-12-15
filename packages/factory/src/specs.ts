import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parseHeaderId } from "./ids.ts";

// Reads OpenSpec markdown at the header level only. `openspec validate --strict` owns the
// structure of the documents; the factory only needs IDs, sections and line numbers, and it
// also needs them from archived changes, which `openspec show` does not serve.

type Section = "MAIN" | "ADDED" | "MODIFIED" | "REMOVED" | "RENAMED";

export interface Scenario {
  id: string | undefined;
  name: string;
  line: number;
}

export interface Requirement {
  id: string | undefined;
  name: string;
  line: number;
  section: Section;
  scenarios: Scenario[];
}

export interface Rename {
  from: string | undefined;
  to: string | undefined;
  line: number;
}

export interface Marker {
  file: string;
  line: number;
  text: string;
}

export interface SpecFile {
  /** Repo-relative path. */
  path: string;
  /** Capability path, relative to the `specs/` folder that holds the file. */
  capability: string;
  requirements: Requirement[];
  renames: Rename[];
  clarifications: Marker[];
}

export interface Change {
  id: string;
  dir: string;
  deltas: SpecFile[];
  /** Clarification markers in every markdown file of the change. */
  clarifications: Marker[];
}

export interface SpecRepo {
  root: string;
  main: SpecFile[];
  changes: Change[];
  archived: Change[];
}

const SECTION = /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements\s*$/i;
const REQUIREMENT = /^###\s+Requirement:\s*(.*)$/;
const SCENARIO = /^####\s+Scenario:\s*(.*)$/;
const RENAME_LINE = /^\s*-\s*(FROM|TO):\s*`?###\s+Requirement:\s*(.*?)`?\s*$/;
const CLARIFICATION = /\[NEEDS CLARIFICATION[^\]]*\]?/g;
const INLINE_CODE = /`[^`]*`/g;
const FENCE = /^\s*(```|~~~)/;

interface ParseState {
  file: SpecFile;
  section: Section;
  current: Requirement | undefined;
  pendingRename: Rename | undefined;
}

/** Handles a `## …` line; returns false when the line is not a section header. */
function onSection(state: ParseState, raw: string): boolean {
  if (!/^##\s/.test(raw)) {
    return false;
  }
  const match = SECTION.exec(raw);
  if (match) {
    state.section = (match[1] ?? "").toUpperCase() as Section;
  }
  state.current = undefined;
  return true;
}

function onRename(state: ParseState, raw: string, line: number): boolean {
  const match = state.section === "RENAMED" ? RENAME_LINE.exec(raw) : null;
  if (!match) {
    return false;
  }
  const { id } = parseHeaderId(match[2] ?? "");
  const pending = state.pendingRename;
  if (match[1] === "FROM") {
    state.pendingRename = { from: id, to: undefined, line };
    state.file.renames.push(state.pendingRename);
  } else if (pending && pending.to === undefined) {
    pending.to = id;
  } else {
    state.file.renames.push({ from: undefined, to: id, line });
  }
  return true;
}

function onHeader(state: ParseState, raw: string, line: number): void {
  const requirement = REQUIREMENT.exec(raw);
  if (requirement) {
    const { id, name } = parseHeaderId(requirement[1] ?? "");
    state.current = { id, name, line, section: state.section, scenarios: [] };
    state.file.requirements.push(state.current);
    return;
  }
  const scenario = SCENARIO.exec(raw);
  if (scenario && state.current) {
    const { id, name } = parseHeaderId(scenario[1] ?? "");
    state.current.scenarios.push({ id, name, line });
  }
}

export function parseSpecMarkdown(text: string, path: string, capability: string): SpecFile {
  const state: ParseState = {
    file: { path, capability, requirements: [], renames: [], clarifications: [] },
    section: "MAIN",
    current: undefined,
    pendingRename: undefined,
  };
  let inFence = false;
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (FENCE.test(raw)) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      return;
    }
    // A marker quoted in an inline code span is documentation, not an open question.
    for (const match of raw.replace(INLINE_CODE, "").matchAll(CLARIFICATION)) {
      state.file.clarifications.push({ file: path, line, text: match[0] });
    }
    if (!(onSection(state, raw) || onRename(state, raw, line))) {
      onHeader(state, raw, line);
    }
  });
  return state.file;
}

function walk(dir: string, accept: (path: string) => boolean): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full, accept));
    } else if (accept(full)) {
      out.push(full);
    }
  }
  return out;
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

function readSpecDir(root: string, specsDir: string): SpecFile[] {
  return walk(specsDir, (p) => p.endsWith(`${sep}spec.md`)).map((full) => {
    const capability = toPosix(relative(specsDir, full)).replace(/\/spec\.md$/, "");
    return parseSpecMarkdown(readFileSync(full, "utf8"), toPosix(relative(root, full)), capability);
  });
}

function readChange(root: string, dir: string, id: string): Change {
  const deltas = readSpecDir(root, join(dir, "specs"));
  const clarifications: Marker[] = deltas.flatMap((d) => d.clarifications);
  for (const full of walk(dir, (p) => p.endsWith(".md"))) {
    if (full.startsWith(join(dir, "specs") + sep)) {
      continue;
    }
    const path = toPosix(relative(root, full));
    const doc = parseSpecMarkdown(readFileSync(full, "utf8"), path, "");
    clarifications.push(...doc.clarifications);
  }
  return { id, dir: toPosix(relative(root, dir)), deltas, clarifications };
}

function subdirs(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .filter((name) => statSync(join(dir, name)).isDirectory())
    .sort();
}

export function loadSpecRepo(root: string): SpecRepo {
  const openspec = join(root, "openspec");
  const changesDir = join(openspec, "changes");
  const archiveDir = join(changesDir, "archive");
  return {
    root,
    main: readSpecDir(root, join(openspec, "specs")),
    changes: subdirs(changesDir)
      .filter((name) => name !== "archive")
      .map((name) => readChange(root, join(changesDir, name), name)),
    archived: subdirs(archiveDir).map((name) => readChange(root, join(archiveDir, name), name)),
  };
}

// ---- derived views -------------------------------------------------------------------------

export interface IdLocation {
  id: string;
  kind: "requirement" | "scenario";
  file: string;
  line: number;
}

function requirementIds(req: Requirement, file: string): IdLocation[] {
  const own: IdLocation[] = req.id
    ? [{ id: req.id, kind: "requirement", file, line: req.line }]
    : [];
  const scenarios = req.scenarios.flatMap((sc): IdLocation[] =>
    sc.id ? [{ id: sc.id, kind: "scenario", file, line: sc.line }] : [],
  );
  return [...own, ...scenarios];
}

function idsOf(files: SpecFile[], sections?: Section[]): IdLocation[] {
  return files.flatMap((file) =>
    file.requirements
      .filter((req) => !sections || sections.includes(req.section))
      .flatMap((req) => requirementIds(req, file.path)),
  );
}

/** IDs defined in the living specs. */
export function mainIds(repo: SpecRepo): IdLocation[] {
  return idsOf(repo.main);
}

/** IDs a change defines or redefines: everything under ADDED and MODIFIED. */
export function changeIds(change: Change): IdLocation[] {
  return idsOf(change.deltas, ["ADDED", "MODIFIED"]);
}

/** IDs that existed once and are gone now: seen in the archive but not in the living specs. */
export function retiredIds(repo: SpecRepo): Set<string> {
  const living = new Set(mainIds(repo).map((l) => l.id));
  const archived = idsOf(repo.archived.flatMap((change) => change.deltas));
  return new Set(archived.map((l) => l.id).filter((id) => !living.has(id)));
}

/** Every ID code and tests may cite: living specs plus in-flight changes. */
export function knownIds(repo: SpecRepo): Set<string> {
  const known = new Set(mainIds(repo).map((l) => l.id));
  for (const change of repo.changes) {
    for (const l of changeIds(change)) {
      known.add(l.id);
    }
  }
  return known;
}

interface ScenarioRef {
  id: string;
  requirement: string;
  name: string;
}

export interface RequirementRef {
  id: string;
  name: string;
  scenarios: ScenarioRef[];
}

function requirementsOf(files: SpecFile[], sections: Section[]): RequirementRef[] {
  const out: RequirementRef[] = [];
  for (const file of files) {
    for (const req of file.requirements) {
      if (!req.id || !sections.includes(req.section)) {
        continue;
      }
      const requirementId = req.id;
      out.push({
        id: requirementId,
        name: req.name,
        scenarios: req.scenarios
          .filter((sc): sc is Scenario & { id: string } => sc.id !== undefined)
          .map((sc) => ({ id: sc.id, requirement: requirementId, name: sc.name })),
      });
    }
  }
  return out;
}

/** Requirements a change adds or modifies, with their scenarios: the work the change asks for. */
export function changeRequirements(change: Change): RequirementRef[] {
  return requirementsOf(change.deltas, ["ADDED", "MODIFIED"]);
}

export function mainRequirements(repo: SpecRepo): RequirementRef[] {
  return requirementsOf(repo.main, ["MAIN"]);
}

/** Requirements an in-flight change modifies or removes: their living scenarios may change. */
export function changingRequirements(repo: SpecRepo): Set<string> {
  const changing = repo.changes.flatMap((c) =>
    c.deltas.flatMap((d) =>
      d.requirements.flatMap((r) =>
        r.id && (r.section === "MODIFIED" || r.section === "REMOVED") ? [r.id] : [],
      ),
    ),
  );
  return new Set(changing);
}

export function findChange(repo: SpecRepo, id: string): Change | undefined {
  return repo.changes.find((c) => c.id === id);
}
