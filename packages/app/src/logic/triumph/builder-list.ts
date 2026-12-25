import { decodeJson } from "@wargaming/core/codec.ts";
import { BATTLE_CARDS, type BattleCardCode } from "@wargaming/core/triumph/army.ts";
import { armyList, type Faction } from "@wargaming/core/triumph/army-lists.ts";
import { TROOP_COSTS, type Troop } from "@wargaming/core/triumph/troop.ts";
import { z } from "zod";
import { BUILDER_TROOP_CODE_IDS, TROOP_TYPE_OF_CODE } from "./builder-codes.ts";

// The builder adds fields without raising its version, so these objects strip unknown fields
// instead of being strict.

const EnvelopeSchema = z.object({
  format: z.literal("triumph-army-builder"),
  version: z.unknown().optional(),
  game: z.unknown().optional(),
  list: z.unknown().optional(),
});

const FactionProbeSchema = z.object({ key: z.string(), armyName: z.string() });

const LineSchema = z.object({
  troopType: z.enum(BUILDER_TROOP_CODE_IDS),
  stands: z.int().min(1).max(100),
  general: z.boolean().optional(),
});

const OptionSchema = z.object({
  description: z.string(),
  battleLine: z.enum(["all", "half", "none"]),
  lines: z.array(LineSchema),
});
type Option = z.infer<typeof OptionSchema>;

const ContingentSchema = z.object({ kind: z.string(), options: z.array(OptionSchema) });
type Contingent = z.infer<typeof ContingentSchema>;

const BattleCardSchema = z.object({
  code: z.string(),
  stands: z.number(),
  attachedTo: z.array(z.string()),
});

const ListSchema = z.object({
  listName: z.string(),
  armyName: z.string(),
  key: z.string(),
  camp: z.array(z.string()),
  contingents: z.array(ContingentSchema),
  battleCards: z.array(BattleCardSchema),
});
type BuilderListData = z.infer<typeof ListSchema>;

// req: army.read
export type BuilderList = {
  faction: Faction;
  name: string;
  cards: BattleCardCode[];
  troops: Troop[];
  unmatched: BattleCardCode[];
};

// req: army.read
/** Why a text isn't a list that can be imported, in the order of `army.import-errors`' messages. */
export type BuilderListError =
  | { error: "not-builder" }
  | { error: "newer" }
  | { error: "fantasy" }
  | { error: "unknown-faction"; armyName: string }
  | { error: "unreadable" }
  | { error: "no-troops" };

export type BuilderListResult =
  { ok: true; list: BuilderList } | ({ ok: false } & BuilderListError);

const NAME_LENGTH = 80;
const NOTE_LENGTH = 120;

// req: army.read-points
/** Cards that set what a stand is worth, then those that add to it, in half points. */
const POINTS_CARDS: readonly { code: BattleCardCode; halfPoints: number; adds: boolean }[] = [
  { code: "AC", halfPoints: 6, adds: false },
  { code: "CC", halfPoints: 6, adds: false },
  { code: "SF", halfPoints: 7, adds: false },
  { code: "PL", halfPoints: 8, adds: false },
  { code: "SS", halfPoints: 2, adds: true },
];
type PointsCard = (typeof POINTS_CARDS)[number];

// req: army.read
/** Reads the JSON that Triumph! Army Builder copies. Never throws. */
export function readBuilderList(text: string): BuilderListResult {
  const envelope = decodeJson(EnvelopeSchema, text);
  if (!envelope.ok) {
    return { ok: false, error: "not-builder" };
  }
  const { version, game, list } = envelope.value;
  if (version !== 1 || game !== "triumph") {
    return failure(unsupported(version, game));
  }
  const probe = FactionProbeSchema.safeParse(list);
  if (probe.success && armyList(probe.data.key) === undefined) {
    return { ok: false, error: "unknown-faction", armyName: probe.data.armyName };
  }
  const parsed = ListSchema.safeParse(list);
  return parsed.success ? fromData(parsed.data) : failure("unreadable");
}

function unsupported(version: unknown, game: unknown): "newer" | "fantasy" | "unreadable" {
  if (version !== 1) {
    return Number.isInteger(version) && Number(version) > 1 ? "newer" : "unreadable";
  }
  return game === "fantasy" ? "fantasy" : "unreadable";
}

function failure(error: "newer" | "fantasy" | "unreadable" | "no-troops"): BuilderListResult {
  return { ok: false, error };
}

function fromData(data: BuilderListData): BuilderListResult {
  const name = trimmed(data.listName, NAME_LENGTH) || trimmed(data.armyName, NAME_LENGTH);
  if (name === "") {
    return failure("unreadable");
  }
  const { applied, unmatched } = matchedCards(data);
  const troops = data.contingents.flatMap((contingent) => contingentTroops(contingent, applied));
  if (troops.length === 0) {
    return failure("no-troops");
  }
  return {
    ok: true,
    list: {
      faction: data.key,
      name,
      cards: cardsOf(data),
      troops: withGeneral(data, troops),
      unmatched,
    },
  };
}

function trimmed(text: string, length: number): string {
  return text.trim().slice(0, length).trim();
}

// req: army.read
function cardsOf({ battleCards, camp }: BuilderListData): BattleCardCode[] {
  const codes = new Set([...battleCards.map(({ code }) => code), ...camp]);
  return BATTLE_CARDS.map(({ code }) => code).filter((code) => codes.has(code));
}

/** A card that changes points and matches its stands, with the descriptions of its options. */
type CardApplied = { card: PointsCard; attachedTo: readonly string[] };

// req: army.read-points
function matchedCards({ contingents, battleCards }: BuilderListData): {
  applied: CardApplied[];
  unmatched: BattleCardCode[];
} {
  const options = contingents.flatMap(({ options: entries }) => entries);
  const applied: CardApplied[] = [];
  const unmatched: BattleCardCode[] = [];
  for (const { code, stands, attachedTo } of battleCards) {
    const card = POINTS_CARDS.find((pointsCard) => pointsCard.code === code);
    if (card === undefined) {
      continue;
    }
    if (standsAttached(options, attachedTo) === stands) {
      applied.push({ card, attachedTo });
    } else if (!unmatched.includes(card.code)) {
      unmatched.push(card.code);
    }
  }
  return { applied, unmatched };
}

function standsAttached(options: readonly Option[], attachedTo: readonly string[]): number {
  return options
    .filter(({ description }) => attachedTo.includes(description))
    .flatMap(({ lines }) => lines)
    .reduce((sum, { stands }) => sum + stands, 0);
}

// req: army.read-stands
function contingentTroops({ kind, options }: Contingent, applied: readonly CardApplied[]): Troop[] {
  return options.flatMap((option) =>
    option.lines.flatMap(({ troopType, stands }) => {
      const troop = optionTroop(TROOP_TYPE_OF_CODE[troopType], option, kind, applied);
      return Array.from({ length: stands }, () => troop);
    }),
  );
}

function optionTroop(
  type: Troop["type"],
  { description, battleLine }: Option,
  kind: Contingent["kind"],
  applied: readonly CardApplied[],
): Troop {
  const halfPoints = halfPointsFor(type, description, applied);
  const note = trimmed(description, NOTE_LENGTH);
  return {
    type,
    ...(halfPoints === TROOP_COSTS[type] * 2 ? {} : { halfPoints }),
    ...(kind === "allied" ? { ally: true } : {}),
    ...(battleLine === "none" ? {} : { battleLine }),
    ...(note === "" ? {} : { note }),
  };
}

// req: army.read-points
function halfPointsFor(
  type: Troop["type"],
  description: string,
  applied: readonly CardApplied[],
): number {
  const cards = applied
    .filter(({ attachedTo }) => attachedTo.includes(description))
    .map(({ card }) => card)
    .sort((a, b) => POINTS_CARDS.indexOf(a) - POINTS_CARDS.indexOf(b));
  return cards.reduce(
    (worth, { halfPoints, adds }) => (adds ? worth + halfPoints : halfPoints),
    TROOP_COSTS[type] * 2,
  );
}

// req: army.read-stands
/** The first stand of the first line whose `general` is true is the general. */
function withGeneral({ contingents }: BuilderListData, troops: Troop[]): Troop[] {
  const lines = contingents.flatMap(({ options }) => options.flatMap(({ lines: l }) => l));
  const index = lines.findIndex(({ general }) => general === true);
  if (index === -1) {
    return troops;
  }
  const first = lines.slice(0, index).reduce((sum, { stands }) => sum + stands, 0);
  return troops.map((troop, at) => (at === first ? { ...troop, general: true } : troop));
}
