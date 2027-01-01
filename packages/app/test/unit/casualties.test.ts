import { applyCommand } from "@wargaming/core/apply-command.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  okState,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { casualtiesForm, casualtyForKey, casualtyIds } from "#/logic/casualties.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const [S1, S2, S3, S4, S5, S6, S7] = REGIMENT_STAND_IDS;

function regiment() {
  const unit = regimentOfSeven().units[0];
  if (unit === undefined) {
    throw new Error("No regiment");
  }
  return unit;
}

describe("casualtyIds", () => {
  it("[unit.casualty#menu] the last stand is S7", () => {
    expect(casualtyIds(regiment(), 1)).toEqual([S7]);
  });

  it("[unit.casualties-dialog#two] the last two are S6 and S7, in order", () => {
    expect(casualtyIds(regiment(), 2)).toEqual([S6, S7]);
  });

  it("[unit.casualties-dialog#all] seven are every stand, and the unit goes with them", () => {
    const standIds = casualtyIds(regiment(), 7);
    expect(standIds).toEqual([S1, S2, S3, S4, S5, S6, S7]);
    const after = applyCommand(regimentOfSeven(), { type: "stands.remove", args: { standIds } });
    expect(okState(after).units).toEqual([]);
  });
});

describe("casualtyForKey", () => {
  const units = (...ids: string[]) => ({ kind: "units", ids }) as const;
  const plain = (code: string) => ({ code, ctrl: false, meta: false });

  it("[unit.casualty#key] X with the regiment selected removes its last stand", () => {
    const game = regimentOfSeven();
    const command = casualtyForKey(plain("KeyX"), units(REGIMENT_UNIT_ID), game);
    expect(command).toEqual({ type: "stands.remove", args: { standIds: [S7] } });
    if (command === null) {
      throw new Error("No command");
    }
    expect(okState(applyCommand(game, command)).units[0]?.standIds).toEqual([
      S1,
      S2,
      S3,
      S4,
      S5,
      S6,
    ]);
  });

  it("[unit.casualty#last] X on a one-stand unit names its stand, and the unit goes with it", () => {
    const game = createNewGame();
    const unit = game.units[0];
    const command = casualtyForKey(plain("KeyX"), units(unit?.id ?? ""), game);
    expect(command).toEqual({
      type: "stands.remove",
      args: { standIds: unit?.standIds },
    });
    expect(command && okState(applyCommand(game, command)).units).toEqual([]);
  });

  it("[unit.casualty#ignored] no command with Ctrl or Cmd held", () => {
    const game = createNewGame();
    const selected = units(game.units[0]?.id ?? "");
    expect(casualtyForKey({ code: "KeyX", ctrl: false, meta: true }, selected, game)).toBeNull();
    expect(casualtyForKey({ code: "KeyX", ctrl: true, meta: false }, selected, game)).toBeNull();
  });

  it("[unit.casualty#ignored] no command for two units, stands, tokens or other keys", () => {
    const game = tableWith(standAt("A", SQUARE_25, 0), standAt("B", SQUARE_25, 100));
    const [first, second] = game.units.map(({ id }) => id);
    expect(casualtyForKey(plain("KeyX"), units(first ?? "", second ?? ""), game)).toBeNull();
    expect(casualtyForKey(plain("KeyX"), units(), game)).toBeNull();
    expect(casualtyForKey(plain("KeyX"), { kind: "stands", ids: ["A"] }, game)).toBeNull();
    expect(casualtyForKey(plain("KeyX"), { kind: "loose", ids: ["T"] }, game)).toBeNull();
    expect(casualtyForKey(plain("KeyE"), units(first ?? ""), game)).toBeNull();
    expect(casualtyForKey(plain("KeyX"), units("missing"), game)).toBeNull();
  });
});

describe("casualtiesForm", () => {
  it("[unit.casualties-dialog#range] 0, 8 and 1.5 are out of range for 7 stands", () => {
    for (const text of ["0", "8", "1.5", "", "two"]) {
      expect(casualtiesForm(text, 7)).toEqual({
        error: "Enter a whole number from 1 to 7.",
        count: null,
      });
    }
  });

  it("[unit.casualties-dialog#two] 2 and 7 are counts for 7 stands", () => {
    expect(casualtiesForm("2", 7)).toEqual({ error: null, count: 2 });
    expect(casualtiesForm("7", 7)).toEqual({ error: null, count: 7 });
  });
});
