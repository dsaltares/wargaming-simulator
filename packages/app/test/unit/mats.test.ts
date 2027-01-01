import { readFileSync, statSync } from "node:fs";
import { MAT_IDS } from "@wargaming/core/model/mat.ts";
import { describe, expect, it } from "vitest";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";

const PUBLIC_DIR = new URL("../../public/", import.meta.url);
const MAX_TEXTURE_BYTES = 1024 * 1024;

describe("the mat catalogue", () => {
  it("[mat.catalog#list] lists the seven mats in order with their names and base colours", () => {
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

  it("[mat.catalog] ships every mat's texture under 1 MB with a CC0 line in the licence", () => {
    const licence = readFileSync(new URL("mats/LICENSE.md", PUBLIC_DIR), "utf8").split("\n");
    for (const mat of MAT_ORDER) {
      const { texture } = MATS[mat];
      expect(statSync(new URL(texture, PUBLIC_DIR)).size).toBeLessThan(MAX_TEXTURE_BYTES);
      const file = texture.replace("mats/", "");
      const line = licence.find((entry) => entry.startsWith(`- \`${file}\``));
      expect(line, `LICENSE.md line for ${file}`).toMatch(/ambientcg\.com\/view\?id=\w+.*CC0 1\.0/);
    }
  });
});
