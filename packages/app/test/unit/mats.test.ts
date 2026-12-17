import { MAT_IDS } from "@wargaming/core/model/mat.ts";
import { describe, expect, it } from "vitest";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";

describe("the mat catalogue", () => {
  it("[mat.catalog] lists the seven mats in order with their names and base colours", () => {
    expect(MAT_ORDER).toEqual(MAT_IDS);
    expect(MAT_ORDER.map((mat) => [mat, MATS[mat].name, MATS[mat].colour])).toEqual([
      ["grass", "Grass", "#606d30"],
      ["grass-dirt", "Grass and dirt", "#989358"],
      ["forest-floor", "Forest floor", "#675a4b"],
      ["wasteland", "Wasteland", "#766248"],
      ["desert", "Desert", "#c2a177"],
      ["snow", "Snow", "#9b9f8e"],
      ["volcanic", "Volcanic", "#2e2e2b"],
    ]);
  });

  it("[mat.catalog] names each mat's texture after its ID under mats/", () => {
    for (const mat of MAT_ORDER) {
      expect(MATS[mat].texture).toBe(`mats/${mat}.jpg`);
    }
  });
});
