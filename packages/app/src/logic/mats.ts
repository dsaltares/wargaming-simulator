import { MAT_IDS, type Mat } from "@wargaming/core/model/mat.ts";

export type MatInfo = {
  name: string;
  /** The texture's average colour, drawn while it loads or if it fails (`mat.fallback`). */
  colour: string;
  /** The texture's path under `public/`. */
  texture: string;
};

// req: mat.catalog
export const MATS: Record<Mat, MatInfo> = {
  grass: { name: "Grass", colour: "#606d30", texture: "mats/grass.jpg" },
  "grass-dirt": { name: "Grass and dirt", colour: "#989358", texture: "mats/grass-dirt.jpg" },
  "forest-floor": { name: "Forest floor", colour: "#675a4b", texture: "mats/forest-floor.jpg" },
  wasteland: { name: "Wasteland", colour: "#766248", texture: "mats/wasteland.jpg" },
  desert: { name: "Desert", colour: "#c2a177", texture: "mats/desert.jpg" },
  snow: { name: "Snow", colour: "#9b9f8e", texture: "mats/snow.jpg" },
  volcanic: { name: "Volcanic", colour: "#2e2e2b", texture: "mats/volcanic.jpg" },
};

export const MAT_ORDER: readonly Mat[] = MAT_IDS;
