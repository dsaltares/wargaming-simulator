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
      [ctrl("z"), ctrl("y"), ctrl("Z", true), ctrl("Y")].map((k) => gameShortcut(k, false)),
    ).toEqual(["undo", "redo", "redo", "redo"]);
  });

  it("[history.keys#windows] Cmd does nothing off macOS, nor do plain or Shift+Y keys", () => {
    const keys = [cmd("z"), { key: "z", ctrl: false, meta: false, shift: false }, ctrl("Y", true)];
    expect(keys.map((k) => gameShortcut(k, false))).toEqual([null, null, null]);
  });

  it("[history.keys#mac] Cmd+Z undoes and Cmd+Shift+Z redoes; Ctrl+Z and Cmd+Y do nothing", () => {
    expect(
      [cmd("z"), cmd("Z", true), ctrl("z"), cmd("y")].map((k) => gameShortcut(k, true)),
    ).toEqual(["undo", "redo", null, null]);
  });

  it("[history.keys] letters follow the layout: the key typing z undoes, whatever its position", () => {
    expect(gameShortcut(ctrl("z"), false)).toBe("undo");
    expect(gameShortcut(ctrl("w"), false)).toBeNull();
  });

  it("[history.keys] Ctrl+S saves and Ctrl+O loads, Cmd on macOS", () => {
    expect([ctrl("s"), ctrl("o"), ctrl("S", true)].map((k) => gameShortcut(k, false))).toEqual([
      "save",
      "load",
      null,
    ]);
    expect([cmd("s"), cmd("O")].map((k) => gameShortcut(k, true))).toEqual(["save", "load"]);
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
