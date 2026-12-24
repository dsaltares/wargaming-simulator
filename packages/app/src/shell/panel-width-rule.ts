export const NARROW_WINDOW_WIDTH = 960;

export type PanelStore = {
  getState(): { open: boolean };
  toggle(): void;
  subscribe(listener: () => void): () => void;
};

export type PanelWindow = {
  readonly innerWidth: number;
  addEventListener(type: "resize", listener: () => void): void;
  removeEventListener(type: "resize", listener: () => void): void;
};

const close = (panel: PanelStore) => {
  if (panel.getState().open) {
    panel.toggle();
  }
};

/** Closes `other` when `panel` opens in a narrow window. */
function closeOtherOnOpen(panel: PanelStore, other: PanelStore, win: PanelWindow): () => void {
  let wasOpen = panel.getState().open;
  return panel.subscribe(() => {
    const open = panel.getState().open;
    if (open && !wasOpen && win.innerWidth < NARROW_WINDOW_WIDTH) {
      close(other);
    }
    wasOpen = open;
  });
}

// req: token.panel-narrow
export function attachPanelWidthRule(
  dice: PanelStore,
  tokens: PanelStore,
  win: PanelWindow,
): { dispose(): void } {
  const onResize = () => {
    if (win.innerWidth < NARROW_WINDOW_WIDTH && dice.getState().open) {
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
