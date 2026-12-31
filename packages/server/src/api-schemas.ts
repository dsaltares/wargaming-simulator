import { z } from "zod";

// req: server.health
export const HealthSchema = z.strictObject({ status: z.literal("ok") });
export const ApiErrorSchema = z.strictObject({
  error: z.enum(["not-found", "forbidden", "too-many-requests"]),
});
