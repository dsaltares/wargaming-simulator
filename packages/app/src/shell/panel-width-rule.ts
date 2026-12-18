import type { DiceStore } from "#/renderer/dice-store.ts";
import type { TokensStore } from "#/renderer/tokens-store.ts";

export const NARROW_WINDOW_WIDTH = 960;

export type DicePanelStore = Pick<DiceStore, "getDice" | "toggle" | "subscribe">;
export type TokensPanelStore = Pick<TokensStore, "getTokens" | "toggle" | "subscribe">;

type PanelStore = Pick<DiceStore, "toggle" | "subscribe"> & { isOpen(): boolean };

export type PanelWindow = {
  readonly innerWidth: number;
  addEventListener(type: "resize", listener: () => void): void;
  removeEventListener(type: "resize", listener: () => void): void;
};

const close = (panel: PanelStore) => {
  if (panel.isOpen()) {
    panel.toggle();
  }
};

/** Closes `other` when `panel` opens in a narrow window. */
function closeOtherOnOpen(panel: PanelStore, other: PanelStore, win: PanelWindow): () => void {
  let wasOpen = panel.isOpen();
  return panel.subscribe(() => {
    const open = panel.isOpen();
    if (open && !wasOpen && win.innerWidth < NARROW_WINDOW_WIDTH) {
      close(other);
    }
    wasOpen = open;
  });
}

// req: token.panel-narrow
export function attachPanelWidthRule(
  diceStore: DicePanelStore,
  tokensStore: TokensPanelStore,
  win: PanelWindow,
): { dispose(): void } {
  const dice = { ...diceStore, isOpen: () => diceStore.getDice().open };
  const tokens = { ...tokensStore, isOpen: () => tokensStore.getTokens().open };
  const onResize = () => {
    if (win.innerWidth < NARROW_WINDOW_WIDTH && dice.isOpen()) {
      close(tokens);
    }
  };
  const unsubscribeDice = closeOtherOnOpen(dice, tokens, win);
  const unsubscribeTokens = closeOtherOnOpen(tokens, dice, win);
  win.addEventListener("resize", onResize);
  return {
    dispose() {
      unsubscribeDice();
      unsubscribeTokens();
      win.removeEventListener("resize", onResize);
    },
  };
}
