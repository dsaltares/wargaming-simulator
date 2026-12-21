import { z } from "zod";
import { isOnTable } from "#/model/clamp.ts";
import { type Deployment, DeploymentSchema, withDeployment } from "#/model/deployment.ts";
import { type GameState, idsInUse, type Table } from "#/model/game-state.ts";
import { TableLengthSchema } from "#/model/table-size.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { onTable } from "./terrain-checks.ts";

// req: setup.command
export const TableSetupSchema = z.strictObject({
  type: z.literal("table.setup"),
  args: z.strictObject({
    width: TableLengthSchema,
    depth: TableLengthSchema,
    deployment: DeploymentSchema.optional(),
  }),
});
export type TableSetup = z.infer<typeof TableSetupSchema>;

// req: setup.command
/** Sets the table's size and replaces its deployment, or removes it when none is given. */
export function apply(
  state: GameState,
  { width, depth, deployment }: TableSetup["args"],
): CommandResult {
  const table = { ...state.table, width, depth };
  if (!fitsOnTable(state, table)) {
    return commandError(
      "off-table",
      "Every stand, terrain piece and loose token must fit on the table",
    );
  }
  const clash = clashingId(state, deployment);
  if (clash !== undefined) {
    return commandError("duplicate-id", `The ID ${clash} is already in use`);
  }
  return { ok: true, state: withDeployment({ ...state, table }, deployment) };
}

// req: setup.command-errors
function fitsOnTable(state: GameState, table: Table): boolean {
  const { stands, terrain, looseTokens = [] } = state;
  return (
    stands.every((stand) => isOnTable(table, stand)) &&
    [...terrain, ...looseTokens].every(({ position }) => onTable(table, position))
  );
}

// req: setup.command-errors
// req: state.ids
/** A zone or line ID already taken; the current deployment's own IDs are free to reuse. */
function clashingId(state: GameState, deployment: Deployment | undefined): string | undefined {
  const seen = new Set(idsInUse(withDeployment(state)));
  const { zones = [], lines = [] } = deployment ?? {};
  return [...zones, ...lines].find(({ id }) => {
    const taken = seen.has(id);
    seen.add(id);
    return taken;
  })?.id;
}
