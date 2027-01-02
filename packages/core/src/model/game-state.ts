import { z } from "zod";
import { ArmiesSchema, type Army } from "#/triumph/army.ts";
import { BattleSchema } from "#/triumph/battle.ts";
import { CampSchema } from "#/triumph/camp.ts";
import { SetupSchema } from "#/triumph/setup.ts";
import { TroopSchema } from "#/triumph/troop.ts";
import { BaseSchema, FacingSchema } from "./base.ts";
import { type Deployment, DeploymentSchema } from "./deployment.ts";
import { RollSchema } from "./dice.ts";
import { checkCloseOrder } from "./formation.ts";
import { PositionSchema, SizeSchema } from "./geometry.ts";
import { type EntityId, EntityIdSchema } from "./ids.ts";
import { type LooseToken, LooseTokensSchema } from "./loose-tokens.ts";
import { MatSchema } from "./mat.ts";
import { DEFAULT_PLAYERS, type Player, StatePlayersSchema, seatOfUnit } from "./players.ts";
import { type TerrainPiece, TerrainPieceSchema } from "./terrain.ts";
import { WoundsSchema } from "./tokens.ts";
import { type Unit, UnitSchema } from "./unit.ts";

// req: state.model
export const StandSchema = z
  .strictObject({
    id: EntityIdSchema,
    base: BaseSchema,
    position: PositionSchema, // centre of the base
    facing: FacingSchema,
    wounds: WoundsSchema.optional(), // req: token.wounds
    troop: TroopSchema.optional(), // req: troop.state
    camp: CampSchema.optional(), // req: camp.state
  })
  // req: camp.state
  .refine(({ troop, camp }) => troop === undefined || camp === undefined, {
    path: ["camp"],
    message: "A stand can't have both a troop and a camp",
  });
export const TableSchema = SizeSchema.extend({
  mat: MatSchema.default("grass"), // req: state.mat-default
});
export const GameStateSchema = z
  .strictObject({
    table: TableSchema,
    terrain: z.array(TerrainPieceSchema).default([]), // req: terrain.default
    stands: z.array(StandSchema),
    units: z.array(UnitSchema),
    rolls: z.array(RollSchema).default([]), // req: dice.state
    looseTokens: LooseTokensSchema.optional(), // req: loose.state
    deployment: DeploymentSchema.optional(), // req: deploy.state
    players: StatePlayersSchema.optional(), // req: player.state
    setup: SetupSchema.optional(), // req: prep.state
    battle: BattleSchema.optional(), // req: battle.state
    armies: ArmiesSchema.optional(), // req: army.state
    game: z.literal("triumph").optional(), // req: pack.state
  })
  .superRefine((state, ctx) => {
    const { terrain, stands, units, looseTokens = [], deployment, players, armies = [] } = state;
    const issues = [
      ...repeatedIds({ terrain, stands, units, looseTokens, deployment, armies }),
      ...membershipIssues(stands, units),
      ...closeOrderIssues(stands, units),
      ...seatIssues(units, players),
      ...armySeatIssues(armies, players),
      ...garrisonIssues(armies, stands, units),
      ...setupIssues(state),
    ];
    for (const issue of issues) {
      ctx.addIssue({ code: "custom", ...issue });
    }
  });
export type Stand = z.infer<typeof StandSchema>;
export type Table = z.infer<typeof TableSchema>;
export type GameState = z.infer<typeof GameStateSchema>;

type Issue = { path: (string | number)[]; message: string };

// req: loose.state
// req: deploy.state
// req: army.off-table
// req: army.lost-camps
export function idsInUse(state: GameState): ReadonlySet<EntityId> {
  const { stands, units, terrain, looseTokens = [], deployment, armies = [] } = state;
  const { zones = [], lines = [] } = deployment ?? {};
  const offTable = armies.flatMap((army) => army.offTable);
  const lostCamps = armies.flatMap((army) => army.lostCamps ?? []);
  return new Set(
    [
      ...stands,
      ...units,
      ...terrain,
      ...looseTokens,
      ...zones,
      ...lines,
      ...offTable,
      ...lostCamps,
    ].map(({ id }) => id),
  );
}

type IdOwners = {
  terrain: readonly TerrainPiece[];
  stands: readonly Stand[];
  units: readonly Unit[];
  looseTokens: readonly LooseToken[];
  deployment: Deployment | undefined;
  armies: readonly Army[];
};

// req: state.membership
// req: terrain.piece
// req: loose.state
// req: deploy.state
// req: army.off-table
// req: army.lost-camps
function repeatedIds({
  terrain,
  stands,
  units,
  looseTokens,
  deployment,
  armies,
}: IdOwners): Issue[] {
  const seen = new Set<string>();
  const { zones = [], lines = [] } = deployment ?? {};
  const entities = [
    ...terrain.map(({ id }, index) => ({ id, path: ["terrain", index, "id"] })),
    ...stands.map(({ id }, index) => ({ id, path: ["stands", index, "id"] })),
    ...units.map(({ id }, index) => ({ id, path: ["units", index, "id"] })),
    ...looseTokens.map(({ id }, index) => ({ id, path: ["looseTokens", index, "id"] })),
    ...zones.map(({ id }, index) => ({ id, path: ["deployment", "zones", index, "id"] })),
    ...lines.map(({ id }, index) => ({ id, path: ["deployment", "lines", index, "id"] })),
    ...armies.flatMap(({ offTable }, i) =>
      offTable.map(({ id }, j) => ({ id, path: ["armies", i, "offTable", j, "id"] })),
    ),
    ...armies.flatMap(({ lostCamps = [] }, i) =>
      lostCamps.map(({ id }, j) => ({ id, path: ["armies", i, "lostCamps", j, "id"] })),
    ),
  ];
  return entities.flatMap(({ id, path }) => {
    const repeated = seen.has(id);
    seen.add(id);
    return repeated ? [{ path, message: `ID ${id} is used twice` }] : [];
  });
}

// req: state.membership
function membershipIssues(stands: readonly Stand[], units: readonly Unit[]): Issue[] {
  const standIds = new Set(stands.map(({ id }) => id));
  const claimed = new Set<string>();
  const issues: Issue[] = [];
  units.forEach((unit, i) => {
    unit.standIds.forEach((id, j) => {
      if (!standIds.has(id) || claimed.has(id)) {
        issues.push({
          path: ["units", i, "standIds", j],
          message: `Stand ${id} is unknown or already in a unit`,
        });
      }
      claimed.add(id);
    });
  });
  stands.forEach(({ id }, k) => {
    if (!claimed.has(id)) {
      issues.push({ path: ["stands", k, "id"], message: `Stand ${id} is in no unit` });
    }
  });
  return issues;
}

// req: state.close-order
function closeOrderIssues(stands: readonly Stand[], units: readonly Unit[]): Issue[] {
  const indexById = new Map(stands.map(({ id }, index) => [id, index]));
  const byId = new Map(stands.map((stand) => [stand.id, stand]));
  return units.flatMap((unit, i): Issue[] => {
    const members = unit.standIds.flatMap((id) => byId.get(id) ?? []);
    const issue =
      members.length === unit.standIds.length ? checkCloseOrder(unit, members) : undefined;
    if (issue === undefined) {
      return [];
    }
    if (issue.code === "base-misfit") {
      const message = "Close order needs bases that fill one slot or a whole block of slots";
      return [{ path: ["units", i, "formation"], message }];
    }
    const { standId, field } = issue;
    const path = ["stands", indexById.get(standId) ?? 0, field];
    return [{ path, message: `Stand ${standId} is not at its slot's ${field}` }];
  });
}

// req: prep.state
function setupIssues({ setup, battle }: GameState): Issue[] {
  return setup !== undefined && battle !== undefined
    ? [{ path: ["setup"], message: "A game can't have both a setup and a battle" }]
    : [];
}

// req: player.unit
function seatIssues(units: readonly Unit[], players: readonly Player[] = DEFAULT_PLAYERS): Issue[] {
  const seats = new Set(players.map(({ seat }) => seat));
  return units.flatMap(({ player = 1 }, i) =>
    seats.has(player)
      ? []
      : [{ path: ["units", i, "player"], message: `No player has seat ${player}` }],
  );
}

// req: army.state
function armySeatIssues(
  armies: readonly Army[],
  players: readonly Player[] = DEFAULT_PLAYERS,
): Issue[] {
  const seats = new Set(players.map(({ seat }) => seat));
  return armies.flatMap(({ seat }, i) =>
    seats.has(seat) ? [] : [{ path: ["armies", i, "seat"], message: `No player has seat ${seat}` }],
  );
}

// req: army.off-table
/** Each garrison's camp is a camp stand on the table, of its army's player, with no other garrison. */
function garrisonIssues(
  armies: readonly Army[],
  stands: readonly Stand[],
  units: readonly Unit[],
): Issue[] {
  const campSeats = campSeatsOf(stands, units);
  const garrisoned = new Set<EntityId>();
  return armies.flatMap(({ seat, offTable }, i) =>
    offTable.flatMap(({ camp }, j): Issue[] => {
      if (camp === undefined) {
        return [];
      }
      const free = campSeats.get(camp) === seat && !garrisoned.has(camp);
      garrisoned.add(camp);
      const path = ["armies", i, "offTable", j, "camp"];
      return free ? [] : [{ path, message: `${camp} isn't a free camp of seat ${seat}` }];
    }),
  );
}

/** The seat of the unit holding each camp stand on the table. */
function campSeatsOf(stands: readonly Stand[], units: readonly Unit[]): Map<EntityId, number> {
  const camps = new Set(stands.filter(({ camp }) => camp !== undefined).map(({ id }) => id));
  return new Map(
    units.flatMap((unit) =>
      unit.standIds.filter((id) => camps.has(id)).map((id) => [id, seatOfUnit(unit)] as const),
    ),
  );
}
