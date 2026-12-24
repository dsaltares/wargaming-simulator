import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { type EntityId, EntityIdSchema } from "#/model/ids.ts";
import { type Seat, SeatSchema } from "#/model/seat.ts";
import { TROOP_COSTS, type Troop, TroopSchema } from "./troop.ts";

// req: army.cards
export const BATTLE_CARDS = [
  { code: "AC", name: "Armored Camelry" },
  { code: "AM", name: "Ambush" },
  { code: "CC", name: "Charging Camelry" },
  { code: "CF", name: "Camel Protected Infantry" },
  { code: "CH", name: "Chained Together" },
  { code: "CT", name: "Charge Through" },
  { code: "DC", name: "Deceptive Deployment" },
  { code: "DD", name: "Deployment Dismounting" },
  { code: "ES", name: "Elephant Screen" },
  { code: "ET", name: "Screenable" },
  { code: "FC", name: "Fortified Camp" },
  { code: "HD", name: "Hoplite Deep Formation" },
  { code: "HL", name: "Hold the Line" },
  { code: "LC", name: "Light Camelry" },
  { code: "MD", name: "Mid-Battle Dismounting" },
  { code: "MI", name: "Mobile Infantry" },
  { code: "NC", name: "No Camp" },
  { code: "PD", name: "Prepared Defenses" },
  { code: "PL", name: "Plaustrella" },
  { code: "PT", name: "Pack Train and Herds" },
  { code: "SB", name: "Supporting Bowmen" },
  { code: "SC", name: "Scythed Chariots and Stampedes" },
  { code: "SF", name: "Sword-Fighting Cavalry" },
  { code: "SP", name: "Supportable" },
  { code: "SS", name: "Shower Shooting" },
  { code: "SV", name: "Separated Valets" },
  { code: "SW", name: "Standard Wagon" },
] as const;
export type BattleCardCode = (typeof BATTLE_CARDS)[number]["code"];

const CARD_CODES = BATTLE_CARDS.map(({ code }) => code);

// req: army.cards
export const BattleCardCodeSchema = z.enum(CARD_CODES as [BattleCardCode, ...BattleCardCode[]]);

// req: army.state
export const ArmyListSchema = z.strictObject({
  name: z
    .string()
    .min(1)
    .max(80)
    .refine((name) => name.trim() === name, "A name can't start or end with whitespace"),
  cards: z
    .array(BattleCardCodeSchema)
    .refine((cards) => cards.join() === CARD_CODES.filter((code) => cards.includes(code)).join(), {
      message: "Battle cards are different codes in the order of the catalogue",
    }),
});
export type ArmyList = z.infer<typeof ArmyListSchema>;

// req: army.off-table
export const OFF_TABLE_PLACES = ["reserve", "aside", "garrison"] as const;
export const OffTablePlaceSchema = z.enum(OFF_TABLE_PLACES);
export type OffTablePlace = z.infer<typeof OffTablePlaceSchema>;

// req: army.off-table
export const OffTableStandSchema = z
  .strictObject({
    id: EntityIdSchema,
    place: OffTablePlaceSchema,
    camp: EntityIdSchema.optional(),
    troop: TroopSchema,
  })
  .refine(({ place, camp }) => (place === "garrison") === (camp !== undefined), {
    path: ["camp"],
    message: "A garrison, and only a garrison, has a camp",
  });
export type OffTableStand = z.infer<typeof OffTableStandSchema>;

// req: army.state
export const ArmySchema = z
  .strictObject({
    seat: SeatSchema,
    list: ArmyListSchema.optional(),
    offTable: z.array(OffTableStandSchema),
  })
  .refine(({ list, offTable }) => list !== undefined || offTable.length > 0, {
    message: "An army without a list has stands off the table",
  });
export type Army = z.infer<typeof ArmySchema>;

// req: army.state
export const ArmiesSchema = z
  .array(ArmySchema)
  .min(1)
  .superRefine((armies, ctx) => {
    armies.forEach(({ seat }, index) => {
      const previous = armies[index - 1];
      if (previous !== undefined && previous.seat >= seat) {
        ctx.addIssue({
          code: "custom",
          path: [index, "seat"],
          message: "Armies are in ascending order of different seats",
        });
      }
    });
  });

// req: army.points
/** What a stand of these troops is worth, in half points. */
export function halfPointsOf(troop: Troop): number {
  return troop.halfPoints ?? TROOP_COSTS[troop.type] * 2;
}

// req: army.state
export function armyOf(state: GameState, seat: Seat): Army | undefined {
  return state.armies?.find((army) => army.seat === seat);
}

// req: army.state
/** The state with `army` in its seat's place; an empty army without a list, and an empty field, are left out. */
export function withArmy(state: GameState, army: Army): GameState {
  const others = (state.armies ?? []).filter(({ seat }) => seat !== army.seat);
  const kept = army.list === undefined && army.offTable.length === 0 ? [] : [army];
  const armies = [...others, ...kept].sort((a, b) => a.seat - b.seat);
  if (armies.length > 0) {
    return { ...state, armies };
  }
  const { armies: _old, ...rest } = state;
  return rest;
}

// req: army.off-table
export function reserveOf(state: GameState, seat: Seat): OffTableStand[] {
  return (armyOf(state, seat)?.offTable ?? []).filter(({ place }) => place === "reserve");
}

// req: army.off-table
export function garrisonOf(state: GameState, campId: EntityId): OffTableStand | undefined {
  return (state.armies ?? [])
    .flatMap(({ offTable }) => offTable)
    .find(({ place, camp }) => place === "garrison" && camp === campId);
}
