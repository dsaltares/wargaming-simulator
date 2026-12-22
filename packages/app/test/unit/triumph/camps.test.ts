import { CAMP_KIND_IDS } from "@wargaming/core/triumph/camp.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { CAMPS, campArtUrl } from "#/logic/triumph/camps.ts";

describe("the camp catalogue", () => {
  it("[camp.kinds#list] lists the four kinds in order with their names", () => {
    expect(CAMP_KIND_IDS.map((id) => [id, CAMPS[id].name])).toEqual([
      ["camp", "Camp"],
      ["fortified-camp", "Fortified Camp"],
      ["pack-camels", "Pack Trains (camels)"],
      ["pack-donkeys", "Pack Trains (donkeys)"],
    ]);
    expect(Object.keys(CAMPS)).toHaveLength(4);
  });

  it("[camp.art-files] finds a kind's art under public/triumph/camps/", () => {
    expect(campArtUrl("fortified-camp")).toBe("/triumph/camps/fortified-camp.webp");
  });
});

describe("each pack's camps", () => {
  it("[pack.data#camps] Generic has none; Triumph! has the four kinds in order", () => {
    expect(PACKS.generic.camps).toEqual([]);
    expect(PACKS.triumph.camps).toEqual(["camp", "fortified-camp", "pack-camels", "pack-donkeys"]);
  });
});
