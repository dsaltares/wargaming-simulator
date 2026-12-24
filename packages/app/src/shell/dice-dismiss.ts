import type { DiceStore } from "#/renderer/dice-store.ts";
import { keyBelongsElsewhere } from "#/renderer/key-owners.ts";

type DismissStore = Pick<DiceStore, "getState" | "toggle">;

// req: dice.panel-dismiss
/** While the Dice panel is open, a press on the view or Escape closes it and does nothing else. */
export function attachDiceDismiss(
  view: HTMLElement,
  win: Window,
  dice: DismissStore,
): { dispose(): void } {
  const onPointerDown = (event: PointerEvent) => {
    if (!dice.getState().open) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    dice.toggle();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !dice.getState().open || keyBelongsElsewhere(event)) {
      return;
    }
    event.stopImmediatePropagation();
    dice.toggle();
  };
  view.addEventListener("pointerdown", onPointerDown, { capture: true });
  win.addEventListener("keydown", onKeyDown, { capture: true });
  return {
    dispose() {
      view.removeEventListener("pointerdown", onPointerDown, { capture: true });
      win.removeEventListener("keydown", onKeyDown, { capture: true });
    },
  };
}
