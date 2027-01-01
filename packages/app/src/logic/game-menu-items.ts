import type { Pack } from "./packs/pack.ts";

export type GameMenuItem =
  | "New game"
  | "Save game"
  | "Load game…"
  | "Players…"
  | "Armies…"
  | "Table"
  | "Units"
  | "Theme"
  | "Game page"
  | "Home";

// req: file.menu, pack.hidden, army.panel, page.leave, online.menu
/**
 * The "Game" menu's items, in order; `online` drops "New game" and "Load game…" and adds
 * "Game page" before "Home".
 */
export function gameMenuItems(
  pack: Pick<Pack, "id" | "units">,
  { online }: { online: boolean },
): GameMenuItem[] {
  const items: (GameMenuItem | false)[] = [
    !online && "New game",
    "Save game",
    !online && "Load game…",
    "Players…",
    pack.id === "triumph" && "Armies…",
    "Table",
    pack.units === "choice" && "Units",
    "Theme",
    online && "Game page",
    "Home",
  ];
  return items.filter((item) => item !== false);
}

/** Whether the menu draws its separator before `item`: the first of the items that leave the table. */
export function separatesBefore(items: readonly GameMenuItem[], item: GameMenuItem): boolean {
  return item === items.find((found) => found === "Game page" || found === "Home");
}
