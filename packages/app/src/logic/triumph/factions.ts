import {
  ARMY_LISTS,
  type ArmyList,
  type Home,
  type Rating,
  type Topography,
} from "@wargaming/core/triumph/army-lists.ts";

const TOPOGRAPHY_NAMES: Readonly<Record<Topography, string>> = {
  arable: "Arable",
  forest: "Forest",
  hilly: "Hilly",
  steppe: "Steppe",
  dry: "Dry",
  marsh: "Marsh",
  delta: "Delta",
};

/** A name or search text with accents removed and in lower case. */
function folded(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

const FOLDED_NAMES: readonly (readonly [ArmyList, string])[] = ARMY_LISTS.map((list) => [
  list,
  folded(list.name),
]);

/** The words typed in a search box; none when it holds only spaces. */
export function searchWords(text: string): readonly string[] {
  return folded(text)
    .split(/\s+/)
    .filter((word) => word !== "");
}

// req: faction.search
/** The lists whose name contains every word typed, in catalogue order, ignoring case and accents. */
export function searchLists(text: string): readonly ArmyList[] {
  const words = searchWords(text);
  if (words.length === 0) {
    return ARMY_LISTS;
  }
  return FOLDED_NAMES.filter(([, name]) => words.every((word) => name.includes(word))).map(
    ([list]) => list,
  );
}

function era(year: number): string {
  return year < 0 ? `${-year} BC` : `${year} AD`;
}

// req: faction.label
function dates({ from, to }: ArmyList): string {
  if (from === to) {
    return era(from);
  }
  if (from < 0 && to > 0) {
    return `${era(from)} – ${era(to)}`;
  }
  return `${Math.abs(from)}–${era(to)}`;
}

// req: faction.label
/** How a list reads wherever it is offered or chosen: "<name> (<dates>)". */
export function listLabel(list: ArmyList): string {
  return `${list.name} (${dates(list)})`;
}

function withNote(text: string, note: string | undefined): string {
  return note === undefined ? text : `${text} (${note})`;
}

// req: faction.summary
/** A rating as the list writes it: "4 (Under Alexander 335-328 BC)". */
export function ratingText({ rating, note }: Rating): string {
  return withNote(String(rating), note);
}

// req: faction.summary
/** A home as the list writes it: "Dry or Delta (728-662 BC)". */
export function homeText({ topographies, note }: Home): string {
  return withNote(topographies.map((each) => TOPOGRAPHY_NAMES[each]).join(" or "), note);
}

function ratings(entries: readonly Rating[]): string {
  return entries.map(ratingText).join("; ");
}

function homes(entries: readonly Home[]): string {
  return entries.map(homeText).join("; ");
}

// req: faction.summary
/** The three lines shown under a row whose player has the list. */
export function listSummary(list: ArmyList): readonly [string, string, string] {
  return [
    `Invasion ${ratings(list.invasion)}`,
    `Maneuver ${ratings(list.maneuver)}`,
    `Home ${homes(list.home)}`,
  ];
}
