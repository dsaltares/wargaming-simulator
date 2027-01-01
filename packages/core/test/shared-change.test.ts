import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { ChangeSchema } from "#/shared/change.ts";
import { StepSchema } from "#/shared/step.ts";
import {
  changeId,
  moveChange,
  playersChange,
  redoChange,
  STAND_A,
  threeStands,
  undoChange,
} from "./shared-fixtures.ts";

const players = [
  { seat: 1, name: "Ann", colour: "red" },
  { seat: 2, name: "Player 2", colour: "blue" },
] as const;

describe("what is sent", () => {
  it.each([
    ["a command", moveChange(changeId("a", 1), STAND_A, 100)],
    [
      "a players.set with the players it replaces",
      playersChange(changeId("a", 2), threeStands(), [...players]),
    ],
    ["an undo", undoChange(changeId("a", 3), changeId("a", 1))],
    ["a redo", redoChange(changeId("a", 4), changeId("a", 1))],
  ])("encodes and decodes %s", (_, change) => {
    expect(decodeJson(ChangeSchema, encodeJson(ChangeSchema, change))).toEqual({
      ok: true,
      value: change,
    });
  });

  it("encodes and decodes a step", () => {
    const step = {
      seq: 1,
      change: moveChange(changeId("a", 1), STAND_A, 100),
      by: "Ana",
      hash: "0b055aba89121f",
    };

    expect(decodeJson(StepSchema, encodeJson(StepSchema, step))).toEqual({ ok: true, value: step });
  });

  it.each([
    [
      "a players.set without replaces",
      {
        id: changeId("a", 1),
        type: "command",
        command: { type: "players.set", args: { players } },
      },
      "replaces",
    ],
    [
      "a move with replaces",
      { ...moveChange(changeId("a", 1), STAND_A, 100), replaces: "0b055aba89121f" },
      "replaces",
    ],
    ["an ID that isn't 21 characters", undoChange("short", changeId("a", 1)), "id"],
    [
      "an unknown command",
      { id: changeId("a", 1), type: "command", command: { type: "stand.fly", args: {} } },
      "command.type",
    ],
    ["an unknown kind of change", { id: changeId("a", 1), type: "shout" }, "type"],
  ])("refuses %s", (_, value, path) => {
    const result = ChangeSchema.safeParse(value);

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path.join(".")).toBe(path);
  });

  it("refuses a step numbered 0 or with a hash that isn't 14 hexadecimal digits", () => {
    const step = {
      seq: 1,
      change: undoChange(changeId("a", 1), changeId("a", 2)),
      by: "Ana",
      hash: "0b055aba89121f",
    };

    expect(StepSchema.safeParse({ ...step, seq: 0 }).success).toBe(false);
    expect(StepSchema.safeParse({ ...step, hash: "0B055ABA89121F" }).success).toBe(false);
  });
});
