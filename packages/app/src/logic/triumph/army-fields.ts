import { armyList, type Faction } from "@wargaming/core/triumph/army-lists.ts";
import { homeText, ratingText } from "#/logic/triumph/factions.ts";
import type { Topography } from "#/logic/triumph/terrain-rules.ts";

export type Army = { invasion: number; maneuver: number; topographies: readonly Topography[] };

export const ARMY_FIELDS = ["invasion", "maneuver", "home"] as const;
export type ArmyFieldName = (typeof ARMY_FIELDS)[number];

/** An army list's entry: what it counts for, and how it reads. */
export type Entry<T> = { value: T; text: string };

/** A field set by the list's only entry, a choice of its entries, or typed without a faction. */
export type ArmyField<T> =
  | { type: "fixed"; entry: Entry<T> }
  | { type: "choice"; entries: readonly Entry<T>[] }
  | { type: "typed" };

export type ArmyFields = {
  invasion: ArmyField<number>;
  maneuver: ArmyField<number>;
  home: ArmyField<readonly Topography[]>;
};

const TYPED: ArmyFields = {
  invasion: { type: "typed" },
  maneuver: { type: "typed" },
  home: { type: "typed" },
};

function fieldOf<T>(entries: readonly Entry<T>[]): ArmyField<T> {
  const [only] = entries;
  return entries.length === 1 && only !== undefined
    ? { type: "fixed", entry: only }
    : { type: "choice", entries };
}

// req: tgen.faction
/** The faction's three fields, its entries written as in `faction.summary`. */
export function armyFields(faction: Faction | undefined): ArmyFields {
  const list = faction === undefined ? undefined : armyList(faction);
  if (list === undefined) {
    return TYPED;
  }
  return {
    invasion: fieldOf(
      list.invasion.map((entry) => ({ value: entry.rating, text: ratingText(entry) })),
    ),
    maneuver: fieldOf(
      list.maneuver.map((entry) => ({ value: entry.rating, text: ratingText(entry) })),
    ),
    home: fieldOf(list.home.map((entry) => ({ value: entry.topographies, text: homeText(entry) }))),
  };
}

/** Each field's entry chosen, by its index; null while it reads "Choose…". */
export type ChosenEntries = Record<ArmyFieldName, number | null>;

/** A player's answers on the step "Topography": a faction's entries, or the fields typed. */
export type ArmyInput =
  { type: "faction"; faction: Faction; chosen: ChosenEntries } | { type: "typed"; army: Army };

export const NO_ARMY: Army = { invasion: 0, maneuver: 0, topographies: [] };

function startingEntry(field: ArmyField<unknown>): number | null {
  return field.type === "fixed" ? 0 : null;
}

// req: tgen.faction, tgen.armies
/** A player's fields as a faction starts them: its only entries, "Choose…" for the others. */
export function startingInput(faction: Faction | undefined): ArmyInput {
  const fields = armyFields(faction);
  if (faction === undefined || fields.home.type === "typed") {
    return { type: "typed", army: NO_ARMY };
  }
  const chosen = {
    invasion: startingEntry(fields.invasion),
    maneuver: startingEntry(fields.maneuver),
    home: startingEntry(fields.home),
  };
  return { type: "faction", faction, chosen };
}

export function inputFaction(input: ArmyInput): Faction | undefined {
  return input.type === "faction" ? input.faction : undefined;
}

// req: tgen.faction
/** The input with the field's entry chosen, if the field offers it. */
export function withEntry(input: ArmyInput, name: ArmyFieldName, index: number): ArmyInput {
  if (input.type === "typed") {
    return input;
  }
  const field = armyFields(input.faction)[name];
  if (field.type !== "choice" || field.entries[index] === undefined) {
    return input;
  }
  return { ...input, chosen: { ...input.chosen, [name]: index } };
}

function chosenValue<T>(field: ArmyField<T>, index: number | null): T | null {
  switch (field.type) {
    case "fixed":
      return field.entry.value;
    case "choice":
      return index === null ? null : (field.entries[index]?.value ?? null);
    case "typed":
      return null;
  }
}

// req: tgen.faction, tgen.armies
/** The army the input counts as, or null while a field is still to be answered. */
export function chosenArmy(input: ArmyInput): Army | null {
  if (input.type === "typed") {
    return input.army.topographies.length > 0 ? input.army : null;
  }
  const fields = armyFields(input.faction);
  const invasion = chosenValue(fields.invasion, input.chosen.invasion);
  const maneuver = chosenValue(fields.maneuver, input.chosen.maneuver);
  const topographies = chosenValue(fields.home, input.chosen.home);
  if (invasion === null || maneuver === null || topographies === null) {
    return null;
  }
  return { invasion, maneuver, topographies };
}
