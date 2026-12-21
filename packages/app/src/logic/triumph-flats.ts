// Generated from the Triumph! Tabletop Simulator base OBJs: each one's base size and the
// top face's rectangle, in pixels, in the flats atlas (public/triumph/flats.webp).

export type AtlasTile = { x: number; y: number; w: number; h: number };

export type TriumphFlat = {
  id: string;
  name: string;
  width: number;
  depth: number;
  tile: AtlasTile;
  general?: AtlasTile;
};

export const TRIUMPH_ATLAS_PATH = "triumph/flats.webp";
export const TRIUMPH_ATLAS_SIZE = { width: 4658, height: 4381 };

export const TRIUMPH_FLATS: readonly TriumphFlat[] = [
  {
    id: "elephant-screen",
    name: "Elephant Screen",
    width: 40,
    depth: 10,
    tile: { x: 519, y: 2350, w: 476, h: 123 },
  },
  {
    id: "elite-foot",
    name: "Elite Foot",
    width: 40,
    depth: 15,
    tile: { x: 14, y: 1735, w: 477, h: 181 },
    general: { x: 3657, y: 1738, w: 475, h: 180 },
  },
  {
    id: "heavy-foot",
    name: "Heavy Foot",
    width: 40,
    depth: 15,
    tile: { x: 2, y: 3517, w: 475, h: 180 },
    general: { x: 3663, y: 2508, w: 475, h: 180 },
  },
  {
    id: "pikes",
    name: "Pikes",
    width: 40,
    depth: 15,
    tile: { x: 14, y: 1529, w: 477, h: 181 },
    general: { x: 3657, y: 1535, w: 475, h: 180 },
  },
  {
    id: "spears",
    name: "Spears",
    width: 40,
    depth: 15,
    tile: { x: 15, y: 1925, w: 475, h: 180 },
    general: { x: 3657, y: 1930, w: 475, h: 180 },
  },
  {
    id: "warriors",
    name: "Warriors",
    width: 40,
    depth: 15,
    tile: { x: 525, y: 761, w: 475, h: 179 },
    general: { x: 4166, y: 764, w: 475, h: 180 },
  },
  {
    id: "archers",
    name: "Archers",
    width: 40,
    depth: 20,
    tile: { x: 15, y: 5, w: 476, h: 240 },
    general: { x: 3655, y: 10, w: 476, h: 240 },
  },
  {
    id: "light-foot",
    name: "Light Foot",
    width: 40,
    depth: 20,
    tile: { x: 15, y: 1020, w: 476, h: 240 },
    general: { x: 3656, y: 1025, w: 476, h: 240 },
  },
  {
    id: "light-spear",
    name: "Light Spear",
    width: 40,
    depth: 20,
    tile: { x: 20, y: 1276, w: 476, h: 240 },
    general: { x: 3661, y: 1281, w: 476, h: 240 },
  },
  {
    id: "prepared-defenses",
    name: "Prepared Defenses",
    width: 40,
    depth: 20,
    tile: { x: 1029, y: 2238, w: 476, h: 240 },
  },
  {
    id: "raiders",
    name: "Raiders",
    width: 40,
    depth: 20,
    tile: { x: 15, y: 508, w: 476, h: 240 },
    general: { x: 3655, y: 512, w: 476, h: 240 },
  },
  {
    id: "skirmishers",
    name: "Skirmishers",
    width: 40,
    depth: 20,
    tile: { x: 15, y: 755, w: 476, h: 240 },
    general: { x: 3656, y: 760, w: 476, h: 240 },
  },
  {
    id: "warband",
    name: "Warband",
    width: 40,
    depth: 20,
    tile: { x: 15, y: 255, w: 476, h: 240 },
    general: { x: 3655, y: 260, w: 476, h: 240 },
  },
  {
    id: "bad-horse",
    name: "Bad Horse",
    width: 40,
    depth: 30,
    tile: { x: 1047, y: 1374, w: 475, h: 358 },
    general: { x: 1036, y: 3524, w: 480, h: 363 },
  },
  {
    id: "bad-monkeys",
    name: "Bad Monkeys",
    width: 40,
    depth: 30,
    tile: { x: 2580, y: 513, w: 475, h: 358 },
  },
  {
    id: "bow-levy",
    name: "Bow Levy",
    width: 40,
    depth: 30,
    tile: { x: 523, y: 7, w: 475, h: 358 },
    general: { x: 4161, y: 10, w: 480, h: 363 },
  },
  {
    id: "elite-cav",
    name: "Elite Cav",
    width: 40,
    depth: 30,
    tile: { x: 19, y: 2126, w: 475, h: 358 },
    general: { x: 3658, y: 2127, w: 480, h: 363 },
  },
  {
    id: "horse-bow",
    name: "Horse Bow",
    width: 40,
    depth: 30,
    tile: { x: 523, y: 958, w: 475, h: 358 },
    general: { x: 4161, y: 961, w: 480, h: 363 },
  },
  {
    id: "jav-cav",
    name: "Jav Cav",
    width: 40,
    depth: 30,
    tile: { x: 523, y: 1346, w: 475, h: 358 },
    general: { x: 4161, y: 1348, w: 480, h: 363 },
  },
  {
    id: "knights",
    name: "Knights",
    width: 40,
    depth: 30,
    tile: { x: 1045, y: 7, w: 475, h: 358 },
    general: { x: 523, y: 3523, w: 480, h: 363 },
  },
  {
    id: "rabble",
    name: "Rabble",
    width: 40,
    depth: 30,
    tile: { x: 523, y: 380, w: 475, h: 358 },
    general: { x: 4161, y: 383, w: 480, h: 363 },
  },
  {
    id: "sword-cav",
    name: "Sword Cav",
    width: 40,
    depth: 30,
    tile: { x: 2571, y: 1251, w: 475, h: 358 },
    general: { x: 3653, y: 3095, w: 480, h: 363 },
  },
  {
    id: "armored-camels-cataphracts",
    name: "Armored Camels Cataphracts",
    width: 40,
    depth: 40,
    tile: { x: 2071, y: 1288, w: 475, h: 476 },
    general: { x: 2598, y: 3291, w: 481, h: 481 },
  },
  {
    id: "artillery",
    name: "Artillery",
    width: 40,
    depth: 40,
    tile: { x: 1562, y: 993, w: 475, h: 476 },
    general: { x: 1569, y: 3537, w: 481, h: 481 },
  },
  {
    id: "battle-taxi",
    name: "Battle Taxi",
    width: 40,
    depth: 40,
    tile: { x: 523, y: 1731, w: 475, h: 476 },
    general: { x: 4162, y: 1733, w: 481, h: 481 },
  },
  {
    id: "camel-protected-infantry",
    name: "Camel Protected Infantry",
    width: 40,
    depth: 40,
    tile: { x: 1576, y: 2031, w: 475, h: 476 },
  },
  {
    id: "camp",
    name: "Camp",
    width: 40,
    depth: 40,
    tile: { x: 1570, y: 1524, w: 475, h: 476 },
  },
  {
    id: "cataphracts",
    name: "Cataphracts",
    width: 40,
    depth: 40,
    tile: { x: 1561, y: 496, w: 475, h: 476 },
    general: { x: 1566, y: 3040, w: 481, h: 481 },
  },
  {
    id: "chained-together-bad-horse",
    name: "Chained Together Bad Horse",
    width: 40,
    depth: 40,
    tile: { x: 4177, y: 2969, w: 475, h: 476 },
    general: { x: 4177, y: 3613, w: 481, h: 481 },
  },
  {
    id: "charging-camels-knights",
    name: "Charging Camels Knights",
    width: 40,
    depth: 40,
    tile: { x: 4171, y: 2348, w: 475, h: 476 },
    general: { x: 3099, y: 2670, w: 481, h: 481 },
  },
  {
    id: "chariots",
    name: "Chariots",
    width: 40,
    depth: 40,
    tile: { x: 1045, y: 878, w: 475, h: 476 },
    general: { x: 1033, y: 3029, w: 480, h: 480 },
  },
  {
    id: "elephants",
    name: "Elephants",
    width: 40,
    depth: 40,
    tile: { x: 2061, y: 1, w: 475, h: 476 },
    general: { x: 2584, y: 2133, w: 481, h: 481 },
  },
  {
    id: "fortified-camp",
    name: "Fortified Camp",
    width: 40,
    depth: 40,
    tile: { x: 2583, y: 1621, w: 475, h: 476 },
  },
  {
    id: "horde",
    name: "Horde",
    width: 40,
    depth: 40,
    tile: { x: 1046, y: 1749, w: 475, h: 476 },
    general: { x: 1034, y: 3900, w: 481, h: 481 },
  },
  {
    id: "light-camels-bad-horse",
    name: "Light Camels Bad Horse",
    width: 40,
    depth: 40,
    tile: { x: 2070, y: 562, w: 475, h: 476 },
    general: { x: 2578, y: 2630, w: 481, h: 481 },
  },
  {
    id: "mobile-infantry",
    name: "Mobile Infantry",
    width: 40,
    depth: 40,
    tile: { x: 2557, y: 5, w: 475, h: 476 },
    general: { x: 3692, y: 3613, w: 483, h: 481 },
  },
  {
    id: "pack-trains-and-herds-camp-camels",
    name: "Pack Trains and Herds Camp Camels",
    width: 40,
    depth: 40,
    tile: { x: 2087, y: 2303, w: 475, h: 476 },
  },
  {
    id: "pack-trains-and-herds-camp-donkeys",
    name: "Pack Trains and Herds Camp Donkeys",
    width: 40,
    depth: 40,
    tile: { x: 10, y: 3727, w: 475, h: 476 },
  },
  {
    id: "pavisiers",
    name: "Pavisiers",
    width: 40,
    depth: 40,
    tile: { x: 1559, y: 1, w: 475, h: 476 },
    general: { x: 1564, y: 2545, w: 481, h: 481 },
  },
  {
    id: "plaustrella",
    name: "Plaustrella",
    width: 40,
    depth: 40,
    tile: { x: 2075, y: 1795, w: 475, h: 476 },
    general: { x: 3126, y: 3300, w: 481, h: 481 },
  },
  {
    id: "scythed-chariot",
    name: "Scythed Chariot",
    width: 40,
    depth: 40,
    tile: { x: 3100, y: 1556, w: 475, h: 476 },
  },
  {
    id: "stampede",
    name: "Stampede",
    width: 40,
    depth: 40,
    tile: { x: 3100, y: 2061, w: 475, h: 476 },
  },
  {
    id: "war-wagon",
    name: "War Wagon",
    width: 40,
    depth: 40,
    tile: { x: 1044, y: 379, w: 475, h: 476 },
    general: { x: 521, y: 3895, w: 481, h: 481 },
  },
  {
    id: "standard-wagon-80",
    name: "Standard Wagon (80 × 40)",
    width: 80,
    depth: 40,
    tile: { x: 7, y: 3006, w: 948, h: 475 },
  },
  {
    id: "standard-wagon-120",
    name: "Standard Wagon (120 × 40)",
    width: 120,
    depth: 40,
    tile: { x: 4, y: 2500, w: 1418, h: 475 },
  },
];

export const TRIUMPH_PACK = "triumph";

/** The look ID of a flat, or of its general's variant. */
export function triumphLookId(flat: TriumphFlat, general: boolean): string {
  return `${TRIUMPH_PACK}/${flat.id}${general && flat.general !== undefined ? "/general" : ""}`;
}

export function triumphFlat(id: string): TriumphFlat | undefined {
  return TRIUMPH_FLATS.find((flat) => flat.id === id);
}

/** The atlas tile a look ID names, if it is a Triumph! flat. */
export function lookTile(lookId: string): AtlasTile | undefined {
  const [pack, kind = "", variant] = lookId.split("/");
  if (pack !== TRIUMPH_PACK) {
    return undefined;
  }
  const flat = triumphFlat(kind);
  return variant === "general" ? flat?.general : flat?.tile;
}

/** Army colours to tint the flats with; the atlas's own red and blue come first. */
export const ARMY_COLOURS: readonly { name: string; colour: string }[] = [
  { name: "Red", colour: "#e5323a" },
  { name: "Blue", colour: "#2f5fb3" },
  { name: "Orange", colour: "#e07b24" },
  { name: "Green", colour: "#3c8a3f" },
  { name: "Purple", colour: "#7a4ea3" },
  { name: "Grey", colour: "#6b6f76" },
];
