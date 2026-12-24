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

/** The panels: Tokens and Armies share one place, left of Dice. */
export type SidePanels = { dice: PanelStore; tokens: PanelStore; armies: PanelStore };

const close = (panel: PanelStore) => {
  if (panel.getState().open) {
    panel.toggle();
  }
};

/** Closes what `others` returns when `panel` opens. */
function closeOthersOnOpen(panel: PanelStore, others: () => readonly PanelStore[]): () => void {
  let wasOpen = panel.getState().open;
  return panel.subscribe(() => {
    const open = panel.getState().open;
    if (open && !wasOpen) {
      others().forEach(close);
    }
    wasOpen = open;
  });
}

// req: token.panel-narrow, army.panel
/**
 * Tokens and Armies close each other at any width; in a narrow window Dice closes both and either
 * closes Dice, and narrowing the window with Dice open closes them.
 */
export function attachPanelWidthRule(
  { dice, tokens, armies }: SidePanels,
  win: PanelWindow,
): { dispose(): void } {
  const narrow = () => win.innerWidth < NARROW_WINDOW_WIDTH;
  const onResize = () => {
    if (narrow() && dice.getState().open) {
      close(tokens);
      close(armies);
    }
  };
  const unsubscribes = [
    closeOthersOnOpen(dice, () => (narrow() ? [tokens, armies] : [])),
    closeOthersOnOpen(tokens, () => (narrow() ? [armies, dice] : [armies])),
    closeOthersOnOpen(armies, () => (narrow() ? [tokens, dice] : [tokens])),
  ];
  win.addEventListener("resize", onResize);
  return {
    dispose() {
      for (const unsubscribe of unsubscribes) {
        unsubscribe();
      }
      win.removeEventListener("resize", onResize);
    },
  };
}
