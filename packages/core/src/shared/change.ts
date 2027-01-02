import { z } from "zod";
import { CommandSchema } from "#/commands/command.ts";
import { EntityIdSchema } from "#/model/ids.ts";
import { StateHashSchema } from "./state-hash.ts";

// req: online.once
export const ChangeIdSchema = EntityIdSchema;
export type ChangeId = z.infer<typeof ChangeIdSchema>;

// req: online.players
export const CommandChangeSchema = z
  .strictObject({
    id: ChangeIdSchema,
    type: z.literal("command"),
    command: CommandSchema,
    replaces: StateHashSchema.optional(),
  })
  .refine(
    ({ command, replaces }) => (command.type === "players.set") === (replaces !== undefined),
    {
      message: "A players.set carries replaces, and no other command does",
      path: ["replaces"],
    },
  );

// req: online.undo
export const UndoChangeSchema = z.strictObject({
  id: ChangeIdSchema,
  type: z.literal("undo"),
  target: ChangeIdSchema,
});

// req: online.undo
export const RedoChangeSchema = z.strictObject({
  id: ChangeIdSchema,
  type: z.literal("redo"),
  target: ChangeIdSchema,
});

// req: online.order
export const ChangeSchema = z.discriminatedUnion("type", [
  CommandChangeSchema,
  UndoChangeSchema,
  RedoChangeSchema,
]);
export type Change = z.infer<typeof ChangeSchema>;
export type CommandChange = Extract<Change, { type: "command" }>;
