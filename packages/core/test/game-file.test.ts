import { describe, expect, it } from "vitest";
import { decodeJson } from "#/codec.ts";
import type { Command } from "#/commands/command.ts";
import {
  AutosaveSchema,
  encodeAutosave,
  encodeGameFile,
  GameFileSchema,
  type ReadResult,
  readAutosave,
  readGameFile,
} from "#/game-file.ts";
import type { History } from "#/history.ts";
import type { Base } from "#/model/base.ts";
import type { GameState } from "#/model/game-state.ts";
import { NEW_GAME_STAND_ID as A, newGame, standAt, tableWith } from "./fixtures.ts";

const EXAMPLE_FILE =
  '{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]},"commands":[{"type":"stand.move","args":{"standId":"V1StGXR8_Z5jdHi6B-myT","to":{"x":300,"y":-200}}}],"step":0}';
const UNKNOWN_STAND = "AAAAAAAAAAAAAAAAAAAAA";

function move(x: number, y: number, standId = A): Command {
  return { type: "stand.move", args: { standId, to: { x, y } } };
}

/** The history of `file.format#example`: one move of `A`, applied and undone. */
function exampleHistory(saved: number | null = 0): History {
  return { initial: newGame(), commands: [move(300, -200)], step: 0, saved };
}

/** `EXAMPLE_FILE` with `from` replaced by `to`; fails the test if `from` is not in it. */
function exampleWith(from: string, to: string): string {
  if (!EXAMPLE_FILE.includes(from)) {
    throw new Error(`${from} is not in the example file`);
  }
  return EXAMPLE_FILE.replace(from, to);
}

function errorOf(result: ReadResult) {
  return result.ok ? undefined : result.error;
}

function replayedOf(result: ReadResult) {
  if (!result.ok) {
    throw new Error(`expected ok, got ${result.error.code}`);
  }
  return result.replayed;
}

describe("file.format", () => {
  it("[file.format#example] encodes the history as the exact file text", () => {
    expect(encodeGameFile(exampleHistory())).toBe(EXAMPLE_FILE);
  });

  it("[file.format#example] reads that text back to the history, saved at its step", () => {
    const { history, states } = replayedOf(readGameFile(EXAMPLE_FILE));
    expect(history).toEqual(exampleHistory());
    expect(states).toHaveLength(2);
    expect(states[0]).toEqual(newGame());
    expect(states[1]?.stands[0]?.position).toEqual({ x: 300, y: -200 });
  });

  it("[file.format#step-range] rejects a step past the last command at the path step", () => {
    const result = decodeJson(GameFileSchema, exampleWith('"step":0', '"step":2'));
    expect(result).toEqual({
      ok: false,
      error: { code: "invalid-shape", path: "step", message: expect.stringMatching(/./) },
    });
  });

  it("[file.format#step-range] accepts a step at the last command", () => {
    expect(decodeJson(GameFileSchema, exampleWith('"step":0', '"step":1')).ok).toBe(true);
  });
});

describe("dice.state", () => {
  it("[dice.state#legacy-file] loads a file saved before dice at step 0 of 1 command with no rolls", () => {
    const { history, states } = replayedOf(readGameFile(exampleWith(',"rolls":[]', "")));
    expect(history.step).toBe(0);
    expect(history.commands).toHaveLength(1);
    expect(states.map(({ rolls }) => rolls)).toEqual([[], []]);
  });
});

describe("state.mat-default", () => {
  it("loads a file saved before mats with Grass, and saves it with the mat", () => {
    const { history, states } = replayedOf(readGameFile(exampleWith(',"mat":"grass"', "")));
    expect(states.map(({ table }) => table.mat)).toEqual(["grass", "grass"]);
    expect(encodeGameFile(history)).toBe(EXAMPLE_FILE);
  });

  it("loads an autosave saved before mats with Grass", () => {
    const text = `{"file":${exampleWith(',"mat":"grass"', "")},"saved":0}`;
    const { states } = replayedOf(readAutosave(text));
    expect(states.map(({ table }) => table.mat)).toEqual(["grass", "grass"]);
  });
});

describe("file.load-errors", () => {
  it("refuses text that isn't JSON as not-a-game", () => {
    expect(errorOf(readGameFile("hello"))).toEqual({ code: "not-a-game" });
  });

  it("refuses JSON without a game file's shape as not-a-game", () => {
    expect(errorOf(readGameFile('{"format":"other","version":2}'))).toEqual({
      code: "not-a-game",
    });
    expect(errorOf(readGameFile(exampleWith('"step":0', '"step":-1')))).toEqual({
      code: "not-a-game",
    });
  });

  it("refuses another version of a game file as unsupported-version", () => {
    expect(errorOf(readGameFile(exampleWith('"version":1', '"version":2')))).toEqual({
      code: "unsupported-version",
    });
    expect(errorOf(readGameFile('{"format":"wargaming-game","version":"1"}'))).toEqual({
      code: "unsupported-version",
    });
  });

  it("refuses a command that can't be replayed as damaged at its 1-based step", () => {
    const text = encodeGameFile({
      ...exampleHistory(),
      commands: [move(10, 0), move(300, -200), move(0, 0, UNKNOWN_STAND), move(20, 0)],
    });
    expect(errorOf(readGameFile(text))).toEqual({ code: "damaged", step: 3 });
  });
});

describe("autosave.storage", () => {
  it("[autosave.storage#format] encodes the autosave as the file wrapped with its saved step", () => {
    expect(encodeAutosave(exampleHistory())).toBe(`{"file":${EXAMPLE_FILE},"saved":0}`);
  });

  it("[autosave.storage#format] reads the autosave back, keeping its saved step", () => {
    const text = `{"file":${exampleWith('"step":0', '"step":1')},"saved":null}`;
    const { history, states } = replayedOf(readAutosave(text));
    expect(history).toEqual({ ...exampleHistory(null), step: 1 });
    expect(states).toHaveLength(2);
  });

  it("rejects an autosave whose saved step is past the last command", () => {
    const result = decodeJson(AutosaveSchema, `{"file":${EXAMPLE_FILE},"saved":2}`);
    expect(result).toMatchObject({ ok: false, error: { code: "invalid-shape", path: "saved" } });
  });

  it("refuses an unreadable autosave with the game file's error codes", () => {
    expect(errorOf(readAutosave('{"file":1}'))).toEqual({ code: "not-a-game" });
    expect(
      errorOf(readAutosave(`{"file":${exampleWith('"version":1', '"version":2')},"saved":0}`)),
    ).toEqual({ code: "unsupported-version" });
    expect(
      errorOf(
        readAutosave(
          `{"file":${exampleWith(`"standId":"${A}"`, `"standId":"${UNKNOWN_STAND}"`)},"saved":0}`,
        ),
      ),
    ).toEqual({ code: "damaged", step: 1 });
  });
});

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const GRID = 10;
const COMMAND_COUNT = 5000;

/** A 10 × 10 grid of 25 mm stands, 100 mm apart, each alone in its unit. */
function gridOfStands(): GameState {
  const stands = Array.from({ length: GRID * GRID }, (_, i) => {
    const id = `G${String(i).padStart(20, "0")}`;
    return standAt(id, SQUARE_25, (i % GRID) * 100 - 450, Math.floor(i / GRID) * 100 - 450);
  });
  return tableWith(...stands);
}

/** Moves every stand in turn 20 mm up and back down, so no move overlaps another stand. */
function gridMoves(initial: GameState): Command[] {
  return Array.from({ length: COMMAND_COUNT }, (_, i) => {
    const stand = initial.stands[i % initial.stands.length];
    if (stand === undefined) {
      throw new Error("no stand");
    }
    const lap = Math.floor(i / initial.stands.length);
    const { x, y } = stand.position;
    return move(x, lap % 2 === 0 ? y + 20 : y, stand.id);
  });
}

describe("file.format replay", () => {
  it("replays a 5,000-command file in under 2 s", () => {
    const initial = gridOfStands();
    const text = encodeGameFile({
      initial,
      commands: gridMoves(initial),
      step: COMMAND_COUNT,
      saved: COMMAND_COUNT,
    });
    const start = performance.now();
    const { history, states } = replayedOf(readGameFile(text));
    const elapsed = performance.now() - start;
    expect(history.commands).toHaveLength(COMMAND_COUNT);
    expect(states).toHaveLength(COMMAND_COUNT + 1);
    expect(elapsed).toBeLessThan(2000);
  });
});
