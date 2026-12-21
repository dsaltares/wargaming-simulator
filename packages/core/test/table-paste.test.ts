import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import type { TablePasteArgs } from "#/commands/table-paste.ts";
import { createGameStore } from "#/game-store.ts";
import type { LooseToken } from "#/model/loose-tokens.ts";
import type { TerrainPiece } from "#/model/terrain.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  okState,
  rejectedCode,
  standAt,
  unitOf,
} from "./fixtures.ts";

const SQUARE = { shape: "rect", width: 25, depth: 25 } as const;
const BLAST_ID = "B1astXq8_Pw3rTz-k7Ld5";

/** The hill of `terrain.piece#json`. */
const HILL: TerrainPiece = {
  id: "H1llXq8_Pw3rTz-k7Ld5A",
  kind: "hill",
  position: { x: -300, y: 150 },
  facing: 450,
  size: { type: "area", outline: "oval", width: 305, depth: 203, height: 38 },
};

function oneStandUnit(n: number, x: number, y = 0): TablePasteArgs["units"][number] {
  const standId = `PasteStand${n}`.padEnd(21, "X");
  return {
    unit: unitOf(`PasteUnit${n}`.padEnd(21, "X"), [standId], LONE_SKIRMISH, `Unit ${n}`),
    stands: [standAt(standId, SQUARE, x, y)],
  };
}

function blast(id: string, x: number, y = 0): LooseToken {
  return { id, kind: "blast", position: { x, y } };
}

function paste(args: Partial<TablePasteArgs>): Command {
  return { type: "table.paste", args: { units: [], terrain: [], looseTokens: [], ...args } };
}

describe("table.paste", () => {
  it("[clip.command#json] decodes and encodes back the command text", () => {
    const text =
      '{"type":"table.paste","args":{"units":[{"unit":{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 2","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]},"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":300,"y":200},"facing":0}]}],"terrain":[],"looseTokens":[{"id":"B1astXq8_Pw3rTz-k7Ld5","kind":"blast","position":{"x":100,"y":0}}]}}';
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it("[clip.command#empty] rejects three empty lists at args", () => {
    const result = decodeJson(
      CommandSchema,
      '{"type":"table.paste","args":{"units":[],"terrain":[],"looseTokens":[]}}',
    );

    expect(result.ok ? undefined : result.error).toEqual({
      code: "invalid-shape",
      path: "args",
      message: expect.stringMatching(/./),
    });
  });

  it("[clip.apply#append] adds a unit, a hill and a blast as one undo step", () => {
    const s0 = newGame();
    const store = createGameStore(s0);
    const pasted = oneStandUnit(2, 300);

    const s1 = okState(
      store.dispatch(
        paste({ units: [pasted], terrain: [HILL], looseTokens: [blast(BLAST_ID, 100)] }),
      ),
    );

    expect(s1.units).toEqual([...s0.units, pasted.unit]);
    expect(s1.stands).toEqual([...s0.stands, ...pasted.stands]);
    expect(s1.terrain).toEqual([HILL]);
    expect(s1.looseTokens).toEqual([blast(BLAST_ID, 100)]);

    expect(store.getHistory().step).toBe(1);
    expect(store.undo()).toBe(true);
    expect(store.getState()).toEqual(s0);
    expect(store.getHistory().step).toBe(0);
  });

  it("[clip.apply#errors] fails with the failing entry's code and changes nothing", () => {
    const s0 = newGame();
    const house: TerrainPiece = {
      id: "H0useXq8_Pw3rTz-k7Ld5",
      kind: "house",
      position: { x: 915, y: 0 },
      facing: 0,
      size: { type: "model" },
    };

    expect(rejectedCode(s0, paste({ units: [oneStandUnit(2, 300), oneStandUnit(3, 310)] }))).toBe(
      "stand-overlap",
    );
    expect(rejectedCode(s0, paste({ looseTokens: [blast(NEW_GAME_STAND_ID, 100)] }))).toBe(
      "duplicate-id",
    );
    expect(rejectedCode(s0, paste({ terrain: [house] }))).toBe("off-table");
    expect(s0).toEqual(newGame());
  });

  it("rejects an ID repeated inside one paste", () => {
    const s0 = newGame();

    expect(
      rejectedCode(s0, paste({ looseTokens: [blast(BLAST_ID, 100), blast(BLAST_ID, 200)] })),
    ).toBe("duplicate-id");
  });

  it("applies the same as unit.add, terrain.add and loose.add in turn", () => {
    const s0 = newGame();
    const pasted = oneStandUnit(2, 300);
    const token = blast(BLAST_ID, 100);

    const s1 = okState(
      applyCommand(s0, paste({ units: [pasted], terrain: [HILL], looseTokens: [token] })),
    );
    const singleAdds: Command[] = [
      { type: "unit.add", args: pasted },
      { type: "terrain.add", args: { piece: HILL } },
      { type: "loose.add", args: { token } },
    ];
    const s3 = singleAdds.reduce((s, command) => okState(applyCommand(s, command)), s0);

    expect(s1).toEqual(s3);
  });
});
