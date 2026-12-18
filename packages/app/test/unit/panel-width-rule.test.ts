import { describe, expect, it } from "vitest";
import { INITIAL_CONTROLS } from "#/logic/dice-controls.ts";
import {
  attachPanelWidthRule,
  type DicePanelStore,
  type PanelWindow,
  type TokensPanelStore,
} from "#/shell/panel-width-rule.ts";

type FakePanel = DicePanelStore & TokensPanelStore & { open: boolean };

function fakePanel(open = false): FakePanel {
  const listeners = new Set<() => void>();
  const panel: FakePanel = {
    open,
    getDice: () => ({ open: panel.open, controls: INITIAL_CONTROLS }),
    getTokens: () => ({ open: panel.open, focus: null }),
    toggle() {
      panel.open = !panel.open;
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return panel;
}

type FakeWindow = PanelWindow & { innerWidth: number; resizeTo(width: number): void };

function fakeWindow(innerWidth: number): FakeWindow {
  const listeners = new Set<() => void>();
  const win: FakeWindow = {
    innerWidth,
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    resizeTo(width) {
      win.innerWidth = width;
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
  return win;
}

describe("the panel width rule", () => {
  it("[token.panel-narrow#swap] at 800 px opening Dice closes Tokens, then opening Tokens closes Dice", () => {
    const dice = fakePanel();
    const tokens = fakePanel(true);
    attachPanelWidthRule(dice, tokens, fakeWindow(800));

    dice.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: false });

    tokens.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: false, tokens: true });
  });

  it("[token.panel-narrow#swap] at 960 px both may be open", () => {
    const dice = fakePanel();
    const tokens = fakePanel(true);
    attachPanelWidthRule(dice, tokens, fakeWindow(960));

    dice.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: true });
  });

  it("[token.panel-narrow#resize] narrowing from 960 to 959 px with both open closes Tokens", () => {
    const dice = fakePanel(true);
    const tokens = fakePanel(true);
    const win = fakeWindow(960);
    attachPanelWidthRule(dice, tokens, win);

    win.resizeTo(959);
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: false });
  });

  it("[token.panel-narrow#resize] narrowing with only Tokens open keeps it open", () => {
    const dice = fakePanel();
    const tokens = fakePanel(true);
    const win = fakeWindow(960);
    attachPanelWidthRule(dice, tokens, win);

    win.resizeTo(700);
    expect(tokens.open).toBe(true);
  });

  it("does nothing once disposed", () => {
    const dice = fakePanel(true);
    const tokens = fakePanel();
    const win = fakeWindow(800);
    attachPanelWidthRule(dice, tokens, win).dispose();

    tokens.toggle();
    win.resizeTo(700);
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: true });
  });
});
