import { z } from "zod";

// req: camp.kinds
export const CAMP_KIND_IDS = ["camp", "fortified-camp", "pack-camels", "pack-donkeys"] as const;
// req: camp.state
export const CampSchema = z.enum(CAMP_KIND_IDS);
export type CampKindId = z.infer<typeof CampSchema>;
