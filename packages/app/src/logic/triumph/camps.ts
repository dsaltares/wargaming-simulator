import type { CampKindId } from "@wargaming/core/triumph/camp.ts";

export type CampInfo = { name: string };

// req: camp.kinds
export const CAMPS: Readonly<Record<CampKindId, CampInfo>> = {
  camp: { name: "Camp" },
  "fortified-camp": { name: "Fortified Camp" },
  "pack-camels": { name: "Pack Trains (camels)" },
  "pack-donkeys": { name: "Pack Trains (donkeys)" },
};

// req: camp.art-files
export function campArtUrl(kind: CampKindId): string {
  return `${import.meta.env.BASE_URL}triumph/camps/${kind}.webp`;
}
