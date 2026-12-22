import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import {
  previewTroop,
  readTroopForm,
  TROOP_STANDS_ERROR,
  troopArtAlt,
  troopFormDefaults,
} from "#/logic/triumph/troop-form.ts";

describe("the troop form", () => {
  it("[pack.add-unit#fields] starts at the pack's first type, 1 stand, no general", () => {
    expect(troopFormDefaults(PACKS.triumph.troops)).toEqual({
      type: "archers",
      stands: "1",
      general: false,
    });
  });

  it.each(["0", "25", "1.5", "", "x"])(
    "[pack.add-unit#stands-range] refuses Stands %j with the message",
    (stands) => {
      expect(readTroopForm({ type: "spear", stands, general: false })).toEqual({
        error: TROOP_STANDS_ERROR,
        troops: null,
      });
      expect(TROOP_STANDS_ERROR).toBe("Enter a whole number from 1 to 24.");
    },
  );

  it("[pack.add-unit#stands-range] accepts 24 stands", () => {
    expect(readTroopForm({ type: "spear", stands: "24", general: true })).toEqual({
      error: undefined,
      troops: { type: "spear", count: 24, general: true },
    });
  });

  it('[troop.preview#follows] reads "Archers", then "Knights", then "Knights, general"', () => {
    const fields = troopFormDefaults(PACKS.triumph.troops);
    const knights = { ...fields, type: "knights" as const };
    const general = { ...knights, general: true };
    expect([fields, knights, general].map((f) => troopArtAlt(previewTroop(f)))).toEqual([
      "Archers",
      "Knights",
      "Knights, general",
    ]);
    expect(previewTroop(general)).toEqual({ type: "knights", general: true });
    expect(previewTroop(knights)).toEqual({ type: "knights" });
  });
});

describe("each pack's troop types", () => {
  it("[pack.data#troops] Generic has none; Triumph! has the 26 types in order and no bases", () => {
    expect(PACKS.generic.troops).toEqual([]);
    expect(PACKS.triumph.troops).toEqual([...TROOP_TYPE_IDS]);
    expect(PACKS.triumph.troops).toHaveLength(26);
    expect(PACKS.triumph.bases).toEqual([]);
  });
});
