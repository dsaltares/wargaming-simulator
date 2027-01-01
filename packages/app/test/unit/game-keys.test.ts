import { describe, expect, it } from "vitest";
import { type GameKey, gameShortcut } from "#/logic/game-keys.ts";
import { isMac } from "#/logic/platform.ts";

function ctrl(key: string, shift = false): GameKey {
  return { key, ctrl: true, meta: false, shift };
}

function cmd(key: string, shift = false): GameKey {
  return { key, ctrl: false, meta: true, shift };
}

describe("game shortcuts", () => {
  it("[history.keys#windows] Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z redo", () => {
    expect(
      [ctrl("z"), ctrl("y"), ctrl("Z", true), ctrl("Y")].map((k) =>
        gameShortcut(k, { mac: false }),
      ),
    ).toEqual(["undo", "redo", "redo", "redo"]);
  });

  it("[history.keys#windows] Cmd does nothing off macOS, nor do plain or Shift+Y keys", () => {
    const keys = [cmd("z"), { key: "z", ctrl: false, meta: false, shift: false }, ctrl("Y", true)];
    expect(keys.map((k) => gameShortcut(k, { mac: false }))).toEqual([null, null, null]);
  });

  it("[history.keys#mac] Cmd+Z undoes and Cmd+Shift+Z redoes; Ctrl+Z and Cmd+Y do nothing", () => {
    expect(
      [cmd("z"), cmd("Z", true), ctrl("z"), cmd("y")].map((k) => gameShortcut(k, { mac: true })),
    ).toEqual(["undo", "redo", null, null]);
  });

  it("[history.keys] letters match upper or lower case: Ctrl+Z with Caps Lock undoes", () => {
    expect(gameShortcut(ctrl("Z"), { mac: false })).toBe("undo");
    expect(gameShortcut(cmd("Z"), { mac: true })).toBe("undo");
  });

  it("[history.keys] Ctrl+S saves and Ctrl+O loads, Cmd on macOS", () => {
    expect(
      [ctrl("s"), ctrl("o"), ctrl("S", true)].map((k) => gameShortcut(k, { mac: false })),
    ).toEqual(["save", "load", null]);
    expect([cmd("s"), cmd("O")].map((k) => gameShortcut(k, { mac: true }))).toEqual([
      "save",
      "load",
    ]);
  });

  it("[select.all-keys#windows] Ctrl+A selects all, upper or lower case; Shift or Cmd does not", () => {
    expect(
      [ctrl("a"), ctrl("A"), ctrl("A", true), cmd("a")].map((k) => gameShortcut(k, { mac: false })),
    ).toEqual(["select-all", "select-all", null, null]);
  });

  it("[select.all-keys#mac] Cmd+A selects all on macOS; Ctrl+A does nothing", () => {
    expect([cmd("a"), cmd("A"), ctrl("a")].map((k) => gameShortcut(k, { mac: true }))).toEqual([
      "select-all",
      "select-all",
      null,
    ]);
  });

  it("[clip.keys#windows] Ctrl+X, C and V cut, copy and paste, upper or lower case; Cmd does not", () => {
    expect(
      [ctrl("x"), ctrl("X"), ctrl("c"), ctrl("C"), ctrl("v"), cmd("x"), cmd("c"), cmd("v")].map(
        (k) => gameShortcut(k, { mac: false }),
      ),
    ).toEqual(["cut", "cut", "copy", "copy", "paste", null, null, null]);
  });

  it("[clip.keys#mac] Cmd+X, C and V cut, copy and paste on macOS; Ctrl does not", () => {
    expect(
      [cmd("X"), cmd("c"), cmd("V"), ctrl("x"), ctrl("c"), ctrl("v")].map((k) =>
        gameShortcut(k, { mac: true }),
      ),
    ).toEqual(["cut", "copy", "paste", null, null, null]);
  });

  it("[history.keys#mac] macOS platforms are recognised, others are not", () => {
    expect(["macOS", "MacIntel", "Windows", "Win32", "Linux x86_64", ""].map(isMac)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });
});
