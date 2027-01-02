import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { canOfferConcede } from "./concede.ts";
import { canOfferFinish } from "./finish-game.ts";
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
  | "Finish game…"
  | "Concede…"
  | "Game page"
  | "Home";

/** Which of the items that finish the game a shared table's menu has. */
export type ResultItems = { finish: boolean; concede: boolean };

type MenuOptions = { online: boolean } & Partial<ResultItems>;

// req: file.menu, pack.hidden, army.panel, page.leave, online.menu, result.menu
/**
 * The "Game" menu's items, in order; `online` drops "New game" and "Load game…" and adds
 * "Game page" before "Home", and `finish` and `concede` add their items before "Game page".
 */
export function gameMenuItems(
  pack: Pick<Pack, "id" | "units">,
  { online, finish = false, concede = false }: MenuOptions,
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
    online && finish && "Finish game…",
    online && concede && "Concede…",
    online && "Game page",
    "Home",
  ];
  return items.filter((item) => item !== false);
}

// req: result.menu
/** From the players the server last sent and the result: only an unfinished game with two or more players has them. */
export function resultItemsOf(players: readonly string[], result: GameResult | null): ResultItems {
  const unfinished = result === null;
  return {
    finish: unfinished && canOfferFinish(players),
    concede: unfinished && canOfferConcede(players),
  };
}

/** Whether the menu draws its separator before `item`: the first of the items that leave the table. */
export function separatesBefore(items: readonly GameMenuItem[], item: GameMenuItem): boolean {
  return item === items.find((found) => found === "Game page" || found === "Home");
}
