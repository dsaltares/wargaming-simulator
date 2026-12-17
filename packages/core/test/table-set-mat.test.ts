import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { CommandSchema } from "#/commands/command.ts";
import { MAT_IDS } from "#/model/mat.ts";
import { newGame, okState } from "./fixtures.ts";

function decodeError(text: string) {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : result.error;
}

describe("table.set-mat", () => {
  it("[state.set-mat#desert] sets the Desert mat and changes nothing else", () => {
    const s0 = newGame();

    const s1 = okState(applyCommand(s0, { type: "table.set-mat", args: { mat: "desert" } }));

    expect(s1.table).toEqual({ width: 1829, depth: 1219, mat: "desert" });
    expect(s1.stands).toBe(s0.stands);
    expect(s1.units).toBe(s0.units);
    expect(s1.rolls).toBe(s0.rolls);
  });

  it("sets the current mat again without failing", () => {
    const s0 = newGame();

    const s1 = okState(applyCommand(s0, { type: "table.set-mat", args: { mat: "grass" } }));

    expect(s1).toEqual(s0);
  });

  it("[state.set-mat#json] decodes and encodes back the command text", () => {
    const text = '{"type":"table.set-mat","args":{"mat":"snow"}}';
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("[state.set-mat#unknown] rejects an unknown mat at args.mat", () => {
    expect(decodeError('{"type":"table.set-mat","args":{"mat":"lava"}}')).toEqual({
      code: "invalid-shape",
      path: "args.mat",
      message: expect.stringMatching(/./),
    });
  });

  it("knows the seven mats of mat.catalog in order", () => {
    expect(MAT_IDS).toEqual([
      "grass",
      "grass-dirt",
      "forest-floor",
      "wasteland",
      "desert",
      "snow",
      "volcanic",
    ]);
  });
});
