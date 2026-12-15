import { z } from "zod";

// req: state.ids
export const EntityIdSchema = z.string().regex(/^[A-Za-z0-9_-]{21}$/);
export type EntityId = z.infer<typeof EntityIdSchema>;
