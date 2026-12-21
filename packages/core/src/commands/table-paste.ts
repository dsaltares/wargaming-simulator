import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { LooseTokenSchema } from "#/model/loose-tokens.ts";
import { TerrainPieceSchema } from "#/model/terrain.ts";
import type { CommandResult } from "./command-result.ts";
import * as looseAdd from "./loose-add.ts";
import * as terrainAdd from "./terrain-add.ts";
import * as unitAdd from "./unit-add.ts";
import { UnitAddArgsSchema } from "./unit-add.ts";

// req: clip.command
export const TablePasteArgsSchema = z
  .strictObject({
    units: z.array(UnitAddArgsSchema),
    terrain: z.array(TerrainPieceSchema),
    looseTokens: z.array(LooseTokenSchema),
  })
  .refine(
    ({ units, terrain, looseTokens }) => units.length + terrain.length + looseTokens.length > 0,
    { message: "A paste holds at least one unit, terrain piece or loose token" },
  );
export type TablePasteArgs = z.infer<typeof TablePasteArgsSchema>;

// req: clip.command
export const TablePasteSchema = z.strictObject({
  type: z.literal("table.paste"),
  args: TablePasteArgsSchema,
});
export type TablePaste = z.infer<typeof TablePasteSchema>;

type Step = (state: GameState) => CommandResult;

// req: clip.apply
/** Adds the units, then the terrain, then the loose tokens, each against the state so far. */
export function apply(
  state: GameState,
  { units, terrain, looseTokens }: TablePasteArgs,
): CommandResult {
  const steps: Step[] = [
    ...units.map(
      (args): Step =>
        (s) =>
          unitAdd.apply(s, args),
    ),
    ...terrain.map(
      (piece): Step =>
        (s) =>
          terrainAdd.apply(s, { piece }),
    ),
    ...looseTokens.map(
      (token): Step =>
        (s) =>
          looseAdd.apply(s, { token }),
    ),
  ];
  let result: CommandResult = { ok: true, state };
  for (const step of steps) {
    if (!result.ok) {
      return result;
    }
    result = step(result.state);
  }
  return result;
}
