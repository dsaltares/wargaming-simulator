export const NARROW_WINDOW_WIDTH = 960;

type Toggleable = {
  toggle(): void;
  subscribe(listener: () => void): () => void;
};

export type DicePanelStore = Toggleable & { getDice(): { open: boolean } };
export type TokensPanelStore = Toggleable & { getTokens(): { open: boolean } };

type PanelStore = Toggleable & { isOpen(): boolean };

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
