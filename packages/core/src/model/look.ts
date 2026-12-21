import { z } from "zod";

// Prototype: a stand's art, from a game pack (`<pack>/<kind>`), tinted with the army's colour.
export const LookIdSchema = z
  .string()
  .max(80)
  .regex(/^[a-z0-9]+(?:[-/][a-z0-9]+)*$/);
export const LookColourSchema = z.string().regex(/^#[0-9a-f]{6}$/);
export const LookSchema = z.strictObject({ id: LookIdSchema, colour: LookColourSchema });
export type Look = z.infer<typeof LookSchema>;
