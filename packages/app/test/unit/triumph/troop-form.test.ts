import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { campArtUrl } from "#/logic/triumph/camps.ts";
import {
  previewArt,
  readTroopForm,
  TROOP_STANDS_ERROR,
  type TroopFormFields,
  troopFormDefaults,
  troopFormStart,
} from "#/logic/triumph/troop-form.ts";
import { troopArtUrl } from "#/logic/triumph/troops.ts";

const DEFAULTS = troopFormDefaults(1, PACKS.triumph.troops);
const spear = (changes: Partial<TroopFormFields>): TroopFormFields => ({
  ...DEFAULTS,
  choice: { kind: "troop", type: "spear" },
  ...changes,
});

describe("the troop form", () => {
  it("[pack.add-unit#fields] starts at the pack's first type, 1 stand, no general", () => {
    expect(DEFAULTS).toEqual({
      player: 1,
      choice: { kind: "troop", type: "archers" },
      stands: "1",
      general: false,
      width: "4.0",
      depth: "2.0",
    });
  });

  it("[battle.add#buttons] Add camp starts Troop type at Camp for the step's player, Add troops as the menu does", () => {
    const troops = PACKS.triumph.troops;
    expect(troopFormStart(2, troops, "camp")).toEqual({
      ...troopFormDefaults(2, troops),
      choice: { kind: "camp", camp: "camp" },
    });
    expect(troopFormStart(1, troops, null)).toEqual(troopFormDefaults(1, troops));
  });

  it("[battle.add#listed] Add camp starts Troop type at the kind of camp the list has", () => {
    expect(troopFormStart(1, PACKS.triumph.troops, "fortified-camp").choice).toEqual({
      kind: "camp",
      camp: "fortified-camp",
    });
  });

  it.each(["0", "25", "1.5", "", "x"])(
    "[pack.add-unit#stands-range] refuses Stands %j with the message",
    (stands) => {
      expect(readTroopForm(spear({ stands }))).toEqual({
        errors: { stands: TROOP_STANDS_ERROR },
        adds: null,
      });
      expect(TROOP_STANDS_ERROR).toBe("Enter a whole number from 1 to 24.");
    },
  );

  it("[pack.add-unit#stands-range] accepts 24 stands", () => {
    expect(readTroopForm(spear({ stands: "24", general: true }))).toEqual({
      errors: {},
      adds: { kind: "troop", type: "spear", count: 24, general: true, player: 1 },
    });
  });

  it("[player.add-field#triumph] adds the troops or the camp for the chosen player", () => {
    const troops = spear({ player: 2, stands: "3" });
    const camp = { ...troops, choice: { kind: "camp", camp: "camp" } } as const;
    expect([troops, camp].map((fields) => readTroopForm(fields).adds?.player)).toEqual([2, 2]);
    expect(troopFormDefaults(2, PACKS.triumph.troops).player).toBe(2);
  });

  it('[troop.preview#follows] reads "Archers", then "Knights", then "Knights, general"', () => {
    const knights = { ...DEFAULTS, choice: { kind: "troop", type: "knights" } } as const;
    const general = { ...knights, general: true };
    expect([DEFAULTS, knights, general].map(previewArt)).toEqual([
      { src: troopArtUrl({ type: "archers" }), alt: "Archers" },
      { src: troopArtUrl({ type: "knights" }), alt: "Knights" },
      { src: troopArtUrl({ type: "knights", general: true }), alt: "Knights, general" },
    ]);
  });

  it('[camp.preview#follows] reads "Pack Trains (camels)", then "Knights, general"', () => {
    const camels = {
      ...DEFAULTS,
      general: true,
      choice: { kind: "camp", camp: "pack-camels" },
    } as const;
    const knights = { ...camels, choice: { kind: "troop", type: "knights" } } as const;
    expect([camels, knights].map(previewArt)).toEqual([
      { src: campArtUrl("pack-camels"), alt: "Pack Trains (camels)" },
      { src: troopArtUrl({ type: "knights", general: true }), alt: "Knights, general" },
    ]);
  });

  it("[camp.fields#swap] a camp ignores a bad Stands, and the troop gets it back", () => {
    const thirty = spear({ stands: "30" });
    const camp = { ...thirty, choice: { kind: "camp", camp: "fortified-camp" } } as const;
    expect(readTroopForm(camp)).toEqual({
      errors: {},
      adds: { kind: "camp", camp: "fortified-camp", width: 80, depth: 40, player: 1 },
    });
    expect(readTroopForm({ ...camp, width: "3", choice: thirty.choice })).toEqual({
      errors: { stands: TROOP_STANDS_ERROR },
      adds: null,
    });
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
