import type { Seat } from "@wargaming/core/model/seat.ts";
import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import type { Troop, TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { wholeNumberIn } from "#/logic/formation-form.ts";
import {
  CAMP_FORM_DEFAULTS,
  type CampFormErrors,
  type CampFormFields,
  type CampSpec,
  readCampForm,
} from "./camp-form.ts";
import { CAMPS, campArtUrl } from "./camps.ts";
import { TROOPS, troopArtUrl } from "./troops.ts";

/** What Troop type holds: a troop type or a kind of camp. */
export type TroopChoice = { kind: "troop"; type: TroopTypeId } | { kind: "camp"; camp: CampKindId };

/** The Triumph! "Add unit" fields as typed, those hidden by the choice included. */
export type TroopFormFields = CampFormFields & {
  player: Seat;
  choice: TroopChoice;
  stands: string;
  general: boolean;
};

/** The troops the form describes: `count` stands of `type`, the first the general if `general`. */
export type TroopSpec = { type: TroopTypeId; count: number; general: boolean; player: Seat };

/** The camp the form describes, and whose it is. */
export type PlayerCampSpec = CampSpec & { player: Seat };

/** What "Add" adds: the troops or the camp. */
export type TroopOrCamp = ({ kind: "troop" } & TroopSpec) | ({ kind: "camp" } & PlayerCampSpec);

export type TroopFormErrors = CampFormErrors & { stands?: string };

export type TroopFormResult = { errors: TroopFormErrors; adds: TroopOrCamp | null };

export const MAX_TROOP_STANDS = 24;
export const TROOP_STANDS_ERROR = `Enter a whole number from 1 to ${MAX_TROOP_STANDS}.`;

// req: pack.add-unit, camp.fields, player.add-field
/** The fields before anything is chosen: the pack's first type, 1 stand, no general, a 4 × 2 MU camp. */
export function troopFormDefaults(player: Seat, troops: readonly TroopTypeId[]): TroopFormFields {
  const [first] = troops;
  if (first === undefined) {
    throw new Error("No troop types");
  }
  return {
    player,
    choice: { kind: "troop", type: first },
    stands: "1",
    general: false,
    ...CAMP_FORM_DEFAULTS,
  };
}

// req: battle.add
/** The fields as "Add unit" opens: Troop type at the kind of camp `camp` when given, else the defaults. */
export function troopFormStart(
  player: Seat,
  troops: readonly TroopTypeId[],
  camp: CampKindId | null,
): TroopFormFields {
  const defaults = troopFormDefaults(player, troops);
  return camp === null ? defaults : { ...defaults, choice: { kind: "camp", camp } };
}

// req: pack.add-unit
function readTroops(
  type: TroopTypeId,
  { stands, general, player }: TroopFormFields,
): TroopFormResult {
  const count = wholeNumberIn(stands, MAX_TROOP_STANDS);
  return count === undefined
    ? { errors: { stands: TROOP_STANDS_ERROR }, adds: null }
    : { errors: {}, adds: { kind: "troop", type, count, general, player } };
}

// req: pack.add-unit, camp.fields, player.add-field
/** The errors of the fields the choice shows, and what "Add" adds when there are none. */
export function readTroopForm(fields: TroopFormFields): TroopFormResult {
  const { choice } = fields;
  if (choice.kind === "troop") {
    return readTroops(choice.type, fields);
  }
  const { errors, camp } = readCampForm(choice.camp, fields);
  return { errors, adds: camp === null ? null : { kind: "camp", ...camp, player: fields.player } };
}

// req: pack.add-unit
export function choiceName(choice: TroopChoice): string {
  return choice.kind === "troop" ? TROOPS[choice.type].name : CAMPS[choice.camp].name;
}

// req: troop.preview
/** The type's name, followed by ", general" for the general's art. */
export function troopArtAlt(troop: Troop): string {
  const { name } = TROOPS[troop.type];
  return troop.general === true ? `${name}, general` : name;
}

// req: troop.preview, camp.preview
/** The art the preview shows and its text alternative. */
export function previewArt({ choice, general }: TroopFormFields): { src: string; alt: string } {
  if (choice.kind === "camp") {
    return { src: campArtUrl(choice.camp), alt: CAMPS[choice.camp].name };
  }
  const troop: Troop = general ? { type: choice.type, general } : { type: choice.type };
  return { src: troopArtUrl(troop), alt: troopArtAlt(troop) };
}
