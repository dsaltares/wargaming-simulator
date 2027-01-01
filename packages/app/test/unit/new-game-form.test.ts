import {
  GAME_LIMIT_MESSAGE,
  GAME_NAME_MESSAGE,
  GAME_PASSWORD_MESSAGE,
} from "@wargaming/core/model/lobby.ts";
import { describe, expect, it } from "vitest";
import { FAILED_MESSAGE, UNREACHABLE_MESSAGE } from "#/logic/form.ts";
import {
  createFailureMessage,
  NEW_GAME_DEFAULTS,
  nameHintOf,
  readNewGameForm,
  seatsFor,
} from "#/logic/new-game-form.ts";

describe("the New game form", () => {
  it("sends a public Generic game for 2 when nothing changed", () => {
    expect(readNewGameForm(NEW_GAME_DEFAULTS)).toEqual({
      errors: {},
      value: { game: "generic", name: "", seats: 2 },
    });
  });

  it("sends a Triumph! game for 2 after 4 players were chosen for Generic", () => {
    expect(seatsFor("triumph", 4)).toBe(2);
    expect(readNewGameForm({ ...NEW_GAME_DEFAULTS, game: "triumph", seats: 4 }).value?.seats).toBe(
      2,
    );
  });

  it("keeps the number chosen for a Generic game", () => {
    expect(seatsFor("generic", 4)).toBe(4);
  });

  it("trims the name, and refuses 41 characters", () => {
    expect(readNewGameForm({ ...NEW_GAME_DEFAULTS, name: "  Friday battle  " }).value?.name).toBe(
      "Friday battle",
    );
    expect(readNewGameForm({ ...NEW_GAME_DEFAULTS, name: "x".repeat(41) })).toEqual({
      errors: { name: GAME_NAME_MESSAGE },
      value: null,
    });
  });

  it("refuses an empty, a 3- and a 65-character password, and keeps one as typed", () => {
    for (const password of ["", "abc", "x".repeat(65)]) {
      expect(readNewGameForm({ ...NEW_GAME_DEFAULTS, access: "private", password }).errors).toEqual(
        { password: GAME_PASSWORD_MESSAGE },
      );
    }
    expect(
      readNewGameForm({ ...NEW_GAME_DEFAULTS, access: "private", password: " sword " }).value
        ?.password,
    ).toBe(" sword ");
  });

  it("shows every invalid field's message at once", () => {
    const form = readNewGameForm({
      ...NEW_GAME_DEFAULTS,
      name: "x".repeat(41),
      access: "private",
      password: "abc",
    });
    expect(form.errors).toEqual({ name: GAME_NAME_MESSAGE, password: GAME_PASSWORD_MESSAGE });
  });

  it("sends a public game without the password typed while Private was chosen", () => {
    expect(
      readNewGameForm({ ...NEW_GAME_DEFAULTS, access: "public", password: "swordfish" }).value,
    ).toEqual({ game: "generic", name: "", seats: 2 });
  });

  it("hints the name the game gets without one", () => {
    expect(nameHintOf("Ana")).toBe("Ana's game");
  });

  it("shows the limit's message for a refusal of the twenty-first game", () => {
    expect(createFailureMessage({ kind: "status", status: 409 })).toBe(GAME_LIMIT_MESSAGE);
    expect(createFailureMessage({ kind: "status", status: 500 })).toBe(FAILED_MESSAGE);
    expect(createFailureMessage({ kind: "unreachable" })).toBe(UNREACHABLE_MESSAGE);
  });
});
