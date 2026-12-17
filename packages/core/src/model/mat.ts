import { z } from "zod";

// req: state.model
// The IDs of mat.catalog, in its order.
export const MAT_IDS = [
  "grass",
  "grass-dirt",
  "forest-floor",
  "wasteland",
  "desert",
  "snow",
  "volcanic",
] as const;
export const MatSchema = z.enum(MAT_IDS);
export type Mat = z.infer<typeof MatSchema>;
