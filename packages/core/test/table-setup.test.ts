import { describe, expect, it } from "vitest";
import { applyCommand } from "#/apply-command.ts";
import { decodeJson, encodeJson } from "#/codec.ts";
import { type Command, CommandSchema } from "#/commands/command.ts";
import { createGameStore } from "#/game-store.ts";
import { type Deployment, withDeployment } from "#/model/deployment.ts";
import type { GameState } from "#/model/game-state.ts";
import { withLooseTokens } from "#/model/loose-tokens.ts";
import { NEW_GAME_STAND_ID, newGame, okState, standAt, tableWith } from "./fixtures.ts";

const LINE_ID = "L1ineXq8_Pw3rTz-k7Ld5";
const ZONE_ID = "Z1oneXq8_Pw3rTz-k7Ld5";
const SQUARE = { shape: "rect", width: 25, depth: 25 } as const;

function setup(width: number, depth: number, deployment?: Deployment): Command {
  return {
    type: "table.setup",
    args: deployment === undefined ? { width, depth } : { width, depth, deployment },
  };
}

function oneLine(id: string, from: [number, number], to: [number, number]): Deployment {
  return {
    zones: [],
    lines: [{ id, from: { x: from[0], y: from[1] }, to: { x: to[0], y: to[1] } }],
  };
}

const ONE_ZONE: Deployment = {
  zones: [
    {
      id: ZONE_ID,
      name: "Deployment Zone A",
      side: "a",
      outline: [
        { x: -914.5, y: 304.8 },
        { x: 914.5, y: 304.8 },
        { x: 914.5, y: 609.5 },
      ],
    },
  ],
  lines: [],
};

function errorCode(state: GameState, command: Command) {
  const result = applyCommand(state, command);
  return result.ok ? undefined : result.error.code;
}

function decodeError(text: string) {
  const result = decodeJson(CommandSchema, text);
  return result.ok ? undefined : result.error;
}

function withHillAt(x: number, y: number): GameState {
  return {
    ...tableWith(),
    terrain: [
      {
        id: "TerrainHXXXXXXXXXXXXX",
        kind: "hill",
        position: { x, y },
        facing: 0,
        size: { type: "area", outline: "oval", width: 305, depth: 203, height: 38 },
      },
    ],
  };
}

function withObjectiveAt(x: number, y: number): GameState {
  return withLooseTokens(tableWith(), [
    { id: "LooseOXXXXXXXXXXXXXXX", kind: "objective", position: { x, y } },
  ]);
}

describe("table.setup", () => {
  it("[setup.command#resize] sets a Battle March table with a line, and undo and redo restore both", () => {
    const s0 = newGame();
    const line = oneLine(LINE_ID, [0, -381], [0, 381]);
    const store = createGameStore(s0);

    const s1 = okState(store.dispatch(setup(1118, 762, line)));

    expect(s1.table).toEqual({ width: 1118, depth: 762, mat: "grass" });
    expect(s1.deployment).toEqual(line);
    expect(s1.stands).toBe(s0.stands);
    expect(s1.units).toBe(s0.units);

    store.undo();
    expect(store.getState().table).toEqual({ width: 1829, depth: 1219, mat: "grass" });
    expect("deployment" in store.getState()).toBe(false);

    store.redo();
    expect(store.getState().table).toEqual({ width: 1118, depth: 762, mat: "grass" });
    expect(store.getState().deployment).toEqual(line);
  });

  it("[setup.command#clear] removes the deployment when it is left out", () => {
    const s0 = withDeployment(newGame(), ONE_ZONE);

    const s1 = okState(applyCommand(s0, setup(1829, 1219)));

    expect("deployment" in s1).toBe(false);
  });

  it("sets the current size and deployment again with an equal state", () => {
    const s0 = withDeployment(newGame(), ONE_ZONE);

    const s1 = okState(applyCommand(s0, setup(1829, 1219, ONE_ZONE)));

    expect(s1).toEqual(s0);
  });

  it("[setup.command#json] decodes and encodes back the command text", () => {
    const text =
      '{"type":"table.setup","args":{"width":960,"depth":640,"deployment":{"zones":[],"lines":[{"id":"L1ineXq8_Pw3rTz-k7Ld5","from":{"x":-480,"y":0},"to":{"x":480,"y":0}}]}}}';
    const decoded = decodeJson(CommandSchema, text);
    if (!decoded.ok) {
      throw new Error(`expected a command, got ${decoded.error.code}`);
    }

    expect(encodeJson(CommandSchema, decoded.value)).toBe(text);
  });

  it.each([
    ['{"type":"table.setup","args":{"width":299,"depth":640}}', "args.width"],
    ['{"type":"table.setup","args":{"width":960,"depth":3601}}', "args.depth"],
    ['{"type":"table.setup","args":{"width":960.5,"depth":640}}', "args.width"],
  ])("[setup.command#sizes] rejects %s at %s", (text, path) => {
    expect(decodeError(text)).toEqual({
      code: "invalid-shape",
      path,
      message: expect.stringMatching(/./),
    });
  });

  it("accepts the smallest and largest sizes", () => {
    expect(decodeError('{"type":"table.setup","args":{"width":300,"depth":3600}}')).toBeUndefined();
  });
});

describe("table.setup errors", () => {
  it("[setup.command-errors#stand] refuses a table the stand would be off, and fits it at the edge", () => {
    const store = createGameStore(tableWith(standAt(NEW_GAME_STAND_ID, SQUARE, 800)));

    const result = store.dispatch(setup(1219, 1219));

    expect(result.ok ? undefined : result.error.code).toBe("off-table");
    expect(store.getState().table).toEqual({ width: 1829, depth: 1219, mat: "grass" });

    const s1 = okState(
      applyCommand(tableWith(standAt(NEW_GAME_STAND_ID, SQUARE, 597)), setup(1219, 1219)),
    );
    expect(s1.table).toEqual({ width: 1219, depth: 1219, mat: "grass" });
  });

  it("[setup.command-errors#terrain-token] refuses a table a hill's or a loose token's centre would be off", () => {
    expect(errorCode(withHillAt(400, 0), setup(610, 610))).toBe("off-table");
    expect(errorCode(withObjectiveAt(0, 400), setup(610, 610))).toBe("off-table");

    expect(errorCode(withHillAt(400, 0), setup(800, 800))).toBeUndefined();
    expect(errorCode(withObjectiveAt(0, 400), setup(800, 800))).toBeUndefined();
  });

  it("[setup.command-errors#duplicate-id] refuses a line with the stand's ID", () => {
    const s0 = newGame();
    const store = createGameStore(s0);

    const result = store.dispatch(setup(1829, 1219, oneLine(NEW_GAME_STAND_ID, [0, -1], [0, 1])));

    expect(result.ok ? undefined : result.error.code).toBe("duplicate-id");
    expect(store.getState()).toBe(s0);
  });

  it("refuses a zone and a line that share an ID", () => {
    const both = { ...ONE_ZONE, lines: oneLine(ZONE_ID, [0, -1], [0, 1]).lines };

    expect(errorCode(newGame(), setup(1829, 1219, both))).toBe("duplicate-id");
  });
});
