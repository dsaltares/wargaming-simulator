import { describe, expect, it } from "vitest";
import {
  attachPanelWidthRule,
  type PanelStore,
  type PanelWindow,
} from "#/shell/panel-width-rule.ts";

type FakePanel = PanelStore & { open: boolean };

function fakePanel(open = false): FakePanel {
  const listeners = new Set<() => void>();
  const panel: FakePanel = {
    open,
    getState: () => ({ open: panel.open }),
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
    attachPanelWidthRule({ dice, tokens, armies: fakePanel() }, fakeWindow(800));

    dice.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: false });

    tokens.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: false, tokens: true });
  });

  it("[token.panel-narrow#swap] at 960 px both may be open", () => {
    const dice = fakePanel();
    const tokens = fakePanel(true);
    attachPanelWidthRule({ dice, tokens, armies: fakePanel() }, fakeWindow(960));

    dice.toggle();
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: true });
  });

  it("[token.panel-narrow#resize] narrowing from 960 to 959 px with both open closes Tokens", () => {
    const dice = fakePanel(true);
    const tokens = fakePanel(true);
    const win = fakeWindow(960);
    attachPanelWidthRule({ dice, tokens, armies: fakePanel() }, win);

    win.resizeTo(959);
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: false });
  });

  it("[token.panel-narrow#resize] narrowing with only Tokens open keeps it open", () => {
    const dice = fakePanel();
    const tokens = fakePanel(true);
    const win = fakeWindow(960);
    attachPanelWidthRule({ dice, tokens, armies: fakePanel() }, win);

    win.resizeTo(700);
    expect(tokens.open).toBe(true);
  });

  it("does nothing once disposed", () => {
    const dice = fakePanel(true);
    const tokens = fakePanel();
    const win = fakeWindow(800);
    attachPanelWidthRule({ dice, tokens, armies: fakePanel() }, win).dispose();

    tokens.toggle();
    win.resizeTo(700);
    expect({ dice: dice.open, tokens: tokens.open }).toEqual({ dice: true, tokens: true });
  });

  it("[army.panel#swap] at 1280 px opening Armies closes Tokens and opening Tokens closes Armies, Dice staying open", () => {
    const dice = fakePanel(true);
    const tokens = fakePanel(true);
    const armies = fakePanel();
    attachPanelWidthRule({ dice, tokens, armies }, fakeWindow(1280));

    armies.toggle();
    expect({ dice: dice.open, tokens: tokens.open, armies: armies.open }).toEqual({
      dice: true,
      tokens: false,
      armies: true,
    });

    tokens.toggle();
    expect({ dice: dice.open, tokens: tokens.open, armies: armies.open }).toEqual({
      dice: true,
      tokens: true,
      armies: false,
    });
  });

  it("[army.panel#narrow] at 800 px Dice closes Armies, then Armies closes Dice", () => {
    const dice = fakePanel();
    const tokens = fakePanel();
    const armies = fakePanel(true);
    attachPanelWidthRule({ dice, tokens, armies }, fakeWindow(800));

    dice.toggle();
    expect({ dice: dice.open, armies: armies.open }).toEqual({ dice: true, armies: false });

    armies.toggle();
    expect({ dice: dice.open, armies: armies.open }).toEqual({ dice: false, armies: true });
  });

  it("narrowing below 960 px with Dice and Armies open closes Armies", () => {
    const dice = fakePanel(true);
    const armies = fakePanel(true);
    const win = fakeWindow(960);
    attachPanelWidthRule({ dice, tokens: fakePanel(), armies }, win);

    win.resizeTo(959);
    expect({ dice: dice.open, armies: armies.open }).toEqual({ dice: true, armies: false });
  });
});
