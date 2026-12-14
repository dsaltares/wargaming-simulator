// Traceable IDs: `<area>.<slug>` for requirements, `<area>.<slug>#<case>` for scenarios.

const SEGMENT = "[a-z0-9][a-z0-9-]*";
const AREA = "[a-z][a-z0-9-]*";

export const REQUIREMENT_ID = new RegExp(`^${AREA}\\.${SEGMENT}$`);
export const SCENARIO_ID = new RegExp(`^${AREA}\\.${SEGMENT}#${SEGMENT}$`);

/** Any ID, requirement or scenario, anywhere in a line of text. */
const ANY_ID_SOURCE = `${AREA}\\.${SEGMENT}(?:#${SEGMENT})?`;

/** `[id] Name` at the start of a header. */
const HEADER_ID = /^\[([^\]]*)\]\s*(.*)$/;

/** `req: measure.distance` in code; several IDs may follow, comma separated. */
const CODE_CITATION = new RegExp(
  `\\breq:\\s*(${ANY_ID_SOURCE}(?:\\s*,\\s*${ANY_ID_SOURCE})*)`,
  "g",
);

/** Leading `[id]` tags of a test name: `[a.b#c] [a.b#d] does things`. */
const TEST_NAME_IDS = new RegExp(`^((?:\\s*\\[${ANY_ID_SOURCE}\\])+)`);
const BRACKETED_ID = new RegExp(`\\[(${ANY_ID_SOURCE})\\]`, "g");

export function isRequirementId(id: string): boolean {
  return REQUIREMENT_ID.test(id);
}

export function isScenarioId(id: string): boolean {
  return SCENARIO_ID.test(id);
}

/** The requirement a scenario ID belongs to. */
export function requirementOf(scenarioId: string): string {
  const hash = scenarioId.indexOf("#");
  return hash === -1 ? scenarioId : scenarioId.slice(0, hash);
}

export interface HeaderId {
  /** The text in brackets, or undefined when the header has no `[...]` prefix. */
  id: string | undefined;
  name: string;
}

export function parseHeaderId(text: string): HeaderId {
  const match = HEADER_ID.exec(text.trim());
  if (!match) {
    return { id: undefined, name: text.trim() };
  }
  return { id: match[1]?.trim(), name: (match[2] ?? "").trim() };
}

export function citationsIn(text: string): string[] {
  const ids: string[] = [];
  for (const match of text.matchAll(CODE_CITATION)) {
    for (const id of (match[1] ?? "").split(",")) {
      ids.push(id.trim());
    }
  }
  return ids;
}

export function testNameIds(title: string): string[] {
  const lead = TEST_NAME_IDS.exec(title);
  if (!lead) {
    return [];
  }
  return [...(lead[1] ?? "").matchAll(BRACKETED_ID)].map((m) => m[1] ?? "");
}

/** Comma or whitespace separated ID list, as written on tickets: `a.b#c, a.b#d`. */
export function parseIdList(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((s) => s.replace(/^`|`$/g, "").trim())
    .filter((s) => s.length > 0);
}
