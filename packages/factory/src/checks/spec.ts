import { isRequirementId, isScenarioId, requirementOf } from "../ids.ts";
import { type CheckResult, type Finding, outcomeOf } from "../result.ts";
import {
  type Change,
  changeIds,
  type IdLocation,
  type Marker,
  mainIds,
  type Rename,
  type Requirement,
  retiredIds,
  type Scenario,
  type SpecFile,
  type SpecRepo,
} from "../specs.ts";

// The mechanical half of the spec gate (the other half is `openspec validate --all --strict`).
// Each rule is a small pure function returning its findings.

function requirementHeader(req: Requirement, file: string): Finding[] {
  const at = { file, line: req.line };
  if (req.id === undefined) {
    return [
      { ...at, rule: "id-missing", message: `Requirement "${req.name}" has no [area.slug] ID` },
    ];
  }
  if (!isRequirementId(req.id)) {
    return [
      {
        ...at,
        rule: "id-malformed",
        message: `Requirement ID "${req.id}" is not of the form area.slug (lowercase, digits, dashes)`,
      },
    ];
  }
  return [];
}

function scenarioHeader(sc: Scenario, req: Requirement, file: string): Finding[] {
  const at = { file, line: sc.line };
  if (sc.id === undefined) {
    return [
      { ...at, rule: "id-missing", message: `Scenario "${sc.name}" has no [area.slug#case] ID` },
    ];
  }
  if (!isScenarioId(sc.id)) {
    return [
      {
        ...at,
        rule: "id-malformed",
        message: `Scenario ID "${sc.id}" is not of the form area.slug#case`,
      },
    ];
  }
  if (req.id && requirementOf(sc.id) !== req.id) {
    return [
      {
        ...at,
        rule: "id-prefix",
        message: `Scenario ID "${sc.id}" does not start with its requirement's ID "${req.id}#"`,
      },
    ];
  }
  return [];
}

function renameIds(rename: Rename, file: string): Finding[] {
  const at = { file, line: rename.line, rule: "rename-id" };
  if (!rename.from || !rename.to) {
    return [
      {
        ...at,
        message: "RENAMED needs a FROM and a TO header, both carrying the requirement's ID",
      },
    ];
  }
  if (rename.from !== rename.to) {
    return [
      {
        ...at,
        message: `RENAMED changes the ID from "${rename.from}" to "${rename.to}"; IDs never change`,
      },
    ];
  }
  return [];
}

/** Every header has a well-formed ID; scenarios sit under their requirement's prefix. */
function headers(file: SpecFile): Finding[] {
  return [
    ...file.requirements.flatMap((req) => [
      ...requirementHeader(req, file.path),
      ...req.scenarios.flatMap((sc) => scenarioHeader(sc, req, file.path)),
    ]),
    ...file.renames.flatMap((r) => renameIds(r, file.path)),
  ];
}

function where(l: IdLocation): string {
  return `${l.file}:${l.line}`;
}

function duplicates(locations: IdLocation[], scope: string): Finding[] {
  const byId = Map.groupBy(locations, (l) => l.id);
  return [...byId]
    .filter(([, ls]) => ls.length > 1)
    .map(([id, ls]) => ({
      file: ls[1]?.file,
      line: ls[1]?.line,
      rule: "id-duplicate",
      message: `ID "${id}" is defined more than once in ${scope} (${ls.map(where).join(", ")})`,
    }));
}

/** ADDED must be new; MODIFIED, REMOVED and RENAMED must name a living requirement. */
function deltaTargets(file: SpecFile, living: Set<string>): Finding[] {
  const findings: Finding[] = [];
  for (const req of file.requirements) {
    if (!req.id) {
      continue;
    }
    const at = { file: file.path, line: req.line };
    if (req.section === "ADDED" && living.has(req.id)) {
      findings.push({
        ...at,
        rule: "id-exists",
        message: `ADDED requirement "${req.id}" already exists in openspec/specs; use MODIFIED`,
      });
    }
    if ((req.section === "MODIFIED" || req.section === "REMOVED") && !living.has(req.id)) {
      findings.push({
        ...at,
        rule: "id-unknown",
        message: `${req.section} requirement "${req.id}" is not in openspec/specs`,
      });
    }
  }
  return [
    ...findings,
    ...file.renames
      .filter((r) => r.from && !living.has(r.from))
      .map((r) => ({
        file: file.path,
        line: r.line,
        rule: "id-unknown",
        message: `RENAMED requirement "${r.from}" is not in openspec/specs`,
      })),
  ];
}

function reused(change: Change, living: Set<string>, retired: Set<string>): Finding[] {
  return changeIds(change)
    .filter((l) => !living.has(l.id) && retired.has(l.id))
    .map((l) => ({
      file: l.file,
      line: l.line,
      rule: "id-reused",
      message: `ID "${l.id}" was used before and removed; IDs are never reused`,
    }));
}

/** A new ID may be introduced by one in-flight change only. */
function crossChange(changes: Change[], living: Set<string>): Finding[] {
  const findings: Finding[] = [];
  const claimed = new Map<string, { change: string; location: IdLocation }>();
  for (const change of changes) {
    const fresh = new Map(
      changeIds(change)
        .filter((l) => !living.has(l.id))
        .map((l) => [l.id, l]),
    );
    for (const [id, l] of fresh) {
      const other = claimed.get(id);
      if (other) {
        findings.push({
          file: l.file,
          line: l.line,
          rule: "id-conflict",
          message: `New ID "${id}" is also introduced by change ${other.change} (${where(other.location)})`,
        });
      } else {
        claimed.set(id, { change: change.id, location: l });
      }
    }
  }
  return findings;
}

function clarifications(markers: Marker[]): Finding[] {
  return markers.map((m) => ({
    ...m,
    rule: "needs-clarification",
    message: `Unresolved ${m.text}`,
  }));
}

export function checkSpec(repo: SpecRepo): CheckResult {
  const main = mainIds(repo);
  const living = new Set(main.map((l) => l.id));
  const retired = retiredIds(repo);

  const findings: Finding[] = [
    ...repo.main.flatMap(headers),
    ...repo.changes.flatMap((c) => c.deltas.flatMap(headers)),
    ...duplicates(main, "openspec/specs"),
    ...repo.changes.flatMap((c) => [
      ...duplicates(changeIds(c), `change ${c.id}`),
      ...c.deltas.flatMap((d) => deltaTargets(d, living)),
      ...reused(c, living, retired),
    ]),
    ...crossChange(repo.changes, living),
    ...clarifications(repo.main.flatMap((f) => f.clarifications)),
    ...clarifications(repo.changes.flatMap((c) => c.clarifications)),
  ];

  return {
    check: "spec",
    outcome: outcomeOf(findings),
    findings,
    data: {
      specs: repo.main.length,
      changes: repo.changes.map((c) => c.id),
      requirements: main.filter((l) => l.kind === "requirement").length,
      scenarios: main.filter((l) => l.kind === "scenario").length,
    },
  };
}
