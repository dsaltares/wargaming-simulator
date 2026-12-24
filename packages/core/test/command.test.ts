import { describe, expect, expectTypeOf, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import {
  type Command,
  type CommandArgs,
  CommandSchema,
  type CommandType,
} from "#/commands/command.ts";
import { StandMoveSchema } from "#/commands/stand-move.ts";

const STAND_ID = "V1StGXR8_Z5jdHi6B-myT";

/** The error decoding the text as a command gives, or undefined if it decodes. */
function decodeError(text: string) {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : result.error;
}

describe("command model", () => {
  it("[state.command-model#example] encodes a move command as the exact JSON text", () => {
    const command: Command = {
      type: "stand.move",
      args: { standId: STAND_ID, to: { x: 300, y: -200 } },
    };

    expect(encodeJson(CommandSchema, command)).toBe(
      '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}',
    );
  });

  it("[state.command-model#args-by-type] rejects stand.move args without to, at args.to", () => {
    expect(decodeError('{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}')).toEqual(
      { code: "invalid-shape", path: "args.to", message: expect.stringMatching(/./) },
    );
  });

  it.each([
    '{"type":"stand.rotate","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","facing":450}}',
    '{"type":"stands.move","args":{"standIds":["V1StGXR8_Z5jdHi6B-myT","Uakgb_J5m9g-0JDMbcJqL"],"by":{"x":10,"y":-5}}}',
    '{"type":"stands.remove","args":{"standIds":["Uakgb_J5m9g-0JDMbcJqL"]}}',
  ])("[state.command-model#new-types] decodes and encodes back %s", (text) => {
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("decodes and encodes back a unit.add command", () => {
    const text =
      '{"type":"unit.add","args":{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Spearmen","formation":{"type":"close-order","files":5},"standIds":["Uakgb_J5m9g-0JDMbcJqL"]},"stands":[{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"oval","width":35,"depth":60},"position":{"x":100,"y":-50},"facing":900}]}}';
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("decodes and encodes back a terrain.set command", () => {
    const text =
      '{"type":"terrain.set","args":{"pieces":[{"id":"TerrainAXXXXXXXXXXXXX","kind":"house","position":{"x":100,"y":-50},"facing":900,"size":{"type":"model"}}]}}';
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("no longer knows stand.add", () => {
    const text =
      '{"type":"stand.add","args":{"stand":{"id":"Uakgb_J5m9g-0JDMbcJqL","base":{"shape":"round","diameter":25},"position":{"x":0,"y":0},"facing":0}}}';
    expect(decodeError(text)?.code).toBe("invalid-shape");
  });

  it("[state.command-model#rotate-args] rejects stand.rotate args without facing, at args.facing", () => {
    expect(
      decodeError('{"type":"stand.rotate","args":{"standId":"V1StGXR8_Z5jdHi6B-myT"}}'),
    ).toEqual({ code: "invalid-shape", path: "args.facing", message: expect.stringMatching(/./) });
  });

  it("rejects an unknown args field at its path", () => {
    expect(
      decodeError(
        '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":1,"y":2},"from":{"x":0,"y":0}}}',
      ),
    ).toEqual({ code: "invalid-shape", path: "args.from", message: expect.stringMatching(/./) });
  });

  it("types commands from the schema", () => {
    expectTypeOf<CommandType>().toEqualTypeOf<
      | "stand.move"
      | "stand.rotate"
      | "stands.move"
      | "stands.remove"
      | "unit.add"
      | "units.remove"
      | "unit.rename"
      | "unit.ungroup"
      | "units.move"
      | "unit.rotate"
      | "units.wheel"
      | "units.turn"
      | "unit.group"
      | "unit.formation"
      | "unit.reform"
      | "unit.swap"
      | "dice.roll"
      | "dice.reroll"
      | "table.set-mat"
      | "table.setup"
      | "table.paste"
      | "terrain.add"
      | "terrain.move"
      | "terrain.rotate"
      | "terrain.resize"
      | "terrain.remove"
      | "terrain.set"
      | "unit.set-token"
      | "stand.set-wounds"
      | "tokens.clear"
      | "loose.add"
      | "loose.move"
      | "loose.set-number"
      | "loose.remove"
      | "stand.set-general"
      | "players.set"
      | "units.set-player"
      | "battle.set"
      | "army.import"
      | "army.place"
      | "army.take-off"
      | "army.set-place"
      | "army.discard"
    >();
    expectTypeOf<CommandArgs<"stand.move">>().toEqualTypeOf<{
      standId: string;
      to: { x: number; y: number };
    }>();
    expect(StandMoveSchema.shape.type.value).toBe("stand.move");
  });
});

describe("decoding commands", () => {
  it("[state.decode#not-json] fails with invalid-json on text that is not JSON", () => {
    expect(decodeError('{"type": "stand.move",')).toEqual({
      code: "invalid-json",
      path: "",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.decode#wrong-shape] fails with invalid-shape at args.to.x for a string coordinate", () => {
    expect(
      decodeError(
        '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":"10","y":0}}}',
      ),
    ).toEqual({ code: "invalid-shape", path: "args.to.x", message: expect.stringMatching(/./) });
  });

  it("[state.decode#unknown-type] fails with invalid-shape at type for an unknown command", () => {
    expect(decodeError('{"type":"stand.fly","args":{}}')).toEqual({
      code: "invalid-shape",
      path: "type",
      message: expect.stringMatching(/./),
    });
  });

  it("[state.decode#valid] decodes a stand.move of the stand to (10, -5)", () => {
    const result = decodeJson(
      CommandSchema,
      '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":10,"y":-5}}}',
    );

    expect(result).toEqual({
      ok: true,
      value: { type: "stand.move", args: { standId: STAND_ID, to: { x: 10, y: -5 } } },
    });
  });

  it("fails with invalid-shape for an overflowing number", () => {
    expect(
      decodeError(
        '{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":1e999,"y":0}}}',
      ),
    ).toEqual({ code: "invalid-shape", path: "args.to.x", message: expect.stringMatching(/./) });
  });
});
