import type { Base } from "@wargaming/core/model/base.ts";
import type { Troop, TroopTypeId } from "@wargaming/core/triumph/troop.ts";

export type TroopGroup =
  "Open order foot" | "Close order foot" | "Open order mounted" | "Close order mounted";

export type TroopInfo = { name: string; group: TroopGroup; depth: number };

const TROOP_WIDTH = 40;

// req: troop.types
export const TROOPS: Readonly<Record<TroopTypeId, TroopInfo>> = {
  archers: { name: "Archers", group: "Open order foot", depth: 20 },
  "bow-levy": { name: "Bow Levy", group: "Open order foot", depth: 30 },
  "light-foot": { name: "Light Foot", group: "Open order foot", depth: 20 },
  "light-spear": { name: "Light Spear", group: "Open order foot", depth: 20 },
  rabble: { name: "Rabble", group: "Open order foot", depth: 30 },
  raiders: { name: "Raiders", group: "Open order foot", depth: 20 },
  skirmishers: { name: "Skirmishers", group: "Open order foot", depth: 20 },
  warband: { name: "Warband", group: "Open order foot", depth: 20 },
  artillery: { name: "Artillery", group: "Close order foot", depth: 40 },
  "elite-foot": { name: "Elite Foot", group: "Close order foot", depth: 15 },
  "heavy-foot": { name: "Heavy Foot", group: "Close order foot", depth: 15 },
  horde: { name: "Horde", group: "Close order foot", depth: 40 },
  pavisiers: { name: "Pavisiers", group: "Close order foot", depth: 40 },
  pike: { name: "Pike", group: "Close order foot", depth: 15 },
  spear: { name: "Spear", group: "Close order foot", depth: 15 },
  "war-wagons": { name: "War Wagons", group: "Close order foot", depth: 40 },
  warriors: { name: "Warriors", group: "Close order foot", depth: 15 },
  "bad-horse": { name: "Bad Horse", group: "Open order mounted", depth: 30 },
  "battle-taxi": { name: "Battle Taxi", group: "Open order mounted", depth: 40 },
  chariots: { name: "Chariots", group: "Open order mounted", depth: 40 },
  "elite-cavalry": { name: "Elite Cavalry", group: "Open order mounted", depth: 30 },
  "horse-bow": { name: "Horse Bow", group: "Open order mounted", depth: 30 },
  "javelin-cavalry": { name: "Javelin Cavalry", group: "Open order mounted", depth: 30 },
  knights: { name: "Knights", group: "Open order mounted", depth: 30 },
  cataphracts: { name: "Cataphracts", group: "Close order mounted", depth: 40 },
  elephants: { name: "Elephants", group: "Close order mounted", depth: 40 },
};

// req: pack.add-unit, army.place-as
/** The types in runs of one group each. */
export function groupRuns(
  troops: readonly TroopTypeId[],
): { group: TroopGroup; types: TroopTypeId[] }[] {
  const runs: { group: TroopGroup; types: TroopTypeId[] }[] = [];
  for (const type of troops) {
    const { group } = TROOPS[type];
    const last = runs.at(-1);
    if (last?.group === group) {
      last.types.push(type);
    } else {
      runs.push({ group, types: [type] });
    }
  }
  return runs;
}

// req: troop.types
export function troopBase(type: TroopTypeId): Extract<Base, { shape: "rect" }> {
  return { shape: "rect", width: TROOP_WIDTH, depth: TROOPS[type].depth };
}

// req: troop.art-files
export function troopArtUrl(troop: Troop): string {
  const file = troop.general === true ? `${troop.type}-general` : troop.type;
  return `${import.meta.env.BASE_URL}triumph/${file}.webp`;
}
