import { z } from "zod";
import type { GameState } from "./game-state.ts";
import { PositionSchema } from "./geometry.ts";
import { EntityIdSchema } from "./ids.ts";

// req: deploy.zone
export const ZONE_SIDES = ["a", "b", "neutral"] as const;
export const ZoneSideSchema = z.enum(ZONE_SIDES);
export type ZoneSide = z.infer<typeof ZoneSideSchema>;

// req: deploy.zone
export const ZoneNameSchema = z
  .string()
  .max(40)
  .refine((name) => name.trim().length > 0, "A name can't be empty or all spaces");

// req: deploy.zone
export const ZoneOutlineSchema = z
  .array(PositionSchema)
  .min(3)
  .max(200)
  .superRefine((outline, ctx) => {
    outline.forEach((point, index) => {
      const previous = outline.at(index - 1);
      if (previous !== undefined && previous.x === point.x && previous.y === point.y) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: "A point equals the one before it",
        });
      }
    });
  });

// req: deploy.zone
export const ZoneSchema = z.strictObject({
  id: EntityIdSchema,
  name: ZoneNameSchema,
  side: ZoneSideSchema,
  outline: ZoneOutlineSchema,
});
export type Zone = z.infer<typeof ZoneSchema>;

// req: deploy.line
export const DeploymentLineSchema = z
  .strictObject({
    id: EntityIdSchema,
    from: PositionSchema,
    to: PositionSchema,
  })
  .refine(({ from, to }) => from.x !== to.x || from.y !== to.y, {
    path: ["to"],
    message: "A line can't end where it starts",
  });
export type DeploymentLine = z.infer<typeof DeploymentLineSchema>;

// req: deploy.state
export const DEPLOYMENT_MAX_ITEMS = 100;

// req: deploy.state
export const DeploymentSchema = z
  .strictObject({
    zones: z.array(ZoneSchema).max(DEPLOYMENT_MAX_ITEMS),
    lines: z.array(DeploymentLineSchema).max(DEPLOYMENT_MAX_ITEMS),
  })
  .refine(
    ({ zones, lines }) => zones.length > 0 || lines.length > 0,
    "A deployment needs a zone or a line",
  );
export type Deployment = z.infer<typeof DeploymentSchema>;

// req: deploy.state
export function withDeployment(state: GameState, deployment?: Deployment): GameState {
  const { deployment: _old, ...rest } = state;
  return deployment === undefined ? rest : { ...rest, deployment };
}
