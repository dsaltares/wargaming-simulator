import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Player, playersOf, seatOfUnit } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import {
  type Army,
  armyOf,
  BATTLE_CARDS,
  garrisonOf,
  halfPointsOf,
  type LostCamp,
  type OffTablePlace,
  type OffTableStand,
} from "@wargaming/core/triumph/army.ts";
import {
  LOST_CAMP_HALF_POINTS,
  lostHalfPoints,
  VICTORY_LOST_POINTS,
  victorSeat,
} from "@wargaming/core/triumph/losses.ts";
import { TROOP_COSTS, type Troop, type TroopTypeId } from "@wargaming/core/triumph/troop.ts";
import { CAMPS } from "./camps.ts";
import { pointsText, standsText } from "./points.ts";
import { TROOPS } from "./troops.ts";

/** The buttons below a row: the reserve's "−", "+" and "All", "Back to reserve" or a lost camp's "Remove". */
export type RowButton = "choose" | "back-to-reserve" | "remove";

/** Equal stands of one place, chosen and moved by their IDs. */
export type ArmyRow = {
  name: string;
  count: number;
  details: string;
  /** What each of its stands is worth. */
  halfPoints: number;
  standIds: EntityId[];
  button: RowButton;
  /** A garrison's "in <camp's unit>". */
  camp?: string;
  /** A set aside bowmen's "Each can support <n> stands.". */
  support?: string;
};

export type ArmySection = { place: OffTablePlace; heading: string; rows: ArmyRow[] };

/** A player's part of the "Armies" panel; `none` for a player with no army and no troops on the table. */
export type ArmyPart =
  | { kind: "none"; seat: Seat; name: string; text: string }
  | {
      kind: "army";
      seat: Seat;
      name: string;
      listName?: string;
      cards?: string;
      onTable: string;
      sections: ArmySection[];
    };

export const NO_ARMY_TEXT = 'No army. Import a list in "Players…".';

const PLACE_LABELS: Readonly<Record<OffTablePlace, string>> = {
  reserve: "Reserve",
  aside: "Set aside",
  garrison: "Garrison",
  lost: "Lost",
};

const BATTLE_LINE_TEXTS = { all: "Battle line", half: "Half battle line" } as const;

function countText(label: string, troops: readonly Troop[]): string {
  const halfPoints = troops.reduce((sum, troop) => sum + halfPointsOf(troop), 0);
  return `${label}: ${standsText(troops.length)}, ${pointsText(halfPoints)}`;
}

const TROOP_FIELDS = ["type", "general", "halfPoints", "ally", "battleLine", "note"] as const;

// req: army.panel-rows
function sameTroop(a: Troop, b: Troop): boolean {
  return TROOP_FIELDS.every((field) => a[field] === b[field]);
}

// req: army.panel-rows
function rowName({ type, general }: Troop): string {
  return general === true ? `${TROOPS[type].name}, general` : TROOPS[type].name;
}

// req: army.panel-rows
function rowDetails(troop: Troop): string {
  return [
    troop.note,
    troop.battleLine === undefined ? undefined : BATTLE_LINE_TEXTS[troop.battleLine],
    troop.ally === true ? "Ally" : undefined,
    `${pointsText(halfPointsOf(troop))} each`,
  ]
    .filter((part) => part !== undefined)
    .join(" · ");
}

// req: army.panel-rows
/** Stands with equal troops share a row, in the order of their first; each garrison has its own. */
export function armyRows(stands: readonly OffTableStand[]): ArmyRow[] {
  const rows: { troop: Troop; row: ArmyRow }[] = [];
  for (const { id, place, troop } of stands) {
    const shared =
      place === "garrison" ? undefined : rows.find((each) => sameTroop(each.troop, troop));
    if (shared === undefined) {
      rows.push({
        troop,
        row: {
          name: rowName(troop),
          count: 1,
          details: rowDetails(troop),
          halfPoints: halfPointsOf(troop),
          standIds: [id],
          button: place === "reserve" ? "choose" : "back-to-reserve",
        },
      });
    } else {
      shared.row.count += 1;
      shared.row.standIds.push(id);
    }
  }
  return rows.map(({ row }) => row);
}

// req: army.choose
/** A row's key: its first stand's ID. */
export function rowKey(row: ArmyRow): EntityId {
  return row.standIds[0] ?? "";
}

// req: army.choose
/** Each row of every reserve by its key, with its number of stands. */
export function reserveRowCounts(game: GameState): Map<EntityId, number> {
  const rows = (game.armies ?? []).flatMap(({ offTable }) =>
    armyRows(offTable.filter(({ place }) => place === "reserve")),
  );
  return new Map(rows.map((row) => [rowKey(row), row.count]));
}

/** The stands chosen in the rows: each row's first, as many as its number. */
export type Choice = { standIds: EntityId[]; text: string };

/** The number of stands chosen in each row, by the row's key. */
export type ChosenCounts = Readonly<Record<EntityId, number>>;

// req: army.choose
/** The number chosen in the row, never more than it has. */
export function chosenIn(chosen: ChosenCounts, row: ArmyRow): number {
  return Math.min(chosen[rowKey(row)] ?? 0, row.count);
}

// req: army.choose
/** The chosen stands, in the rows' order, and "<n> chosen, <points>". */
export function choiceOf(rows: readonly ArmyRow[], chosen: ChosenCounts): Choice {
  const picks = rows.map((row) => ({ row, count: chosenIn(chosen, row) }));
  const standIds = picks.flatMap(({ row, count }) => row.standIds.slice(0, count));
  const halfPoints = picks.reduce((sum, { row, count }) => sum + row.halfPoints * count, 0);
  return { standIds, text: `${standIds.length} chosen, ${pointsText(halfPoints)}` };
}

const SUPPORTING_TYPES: readonly TroopTypeId[] = ["skirmishers", "archers", "bow-levy"];

// req: army.aside-button
function supportText(stand: OffTableStand | undefined): string | undefined {
  if (stand?.place !== "aside" || !SUPPORTING_TYPES.includes(stand.troop.type)) {
    return undefined;
  }
  return `Each can support ${TROOP_COSTS[stand.troop.type]} stands.`;
}

// req: army.garrison-button
function campText(game: GameState, stand: OffTableStand | undefined): string | undefined {
  const campId = stand?.camp;
  const unit =
    campId === undefined ? undefined : game.units.find(({ standIds }) => standIds.includes(campId));
  return unit === undefined ? undefined : `in ${unit.name}`;
}

// req: army.aside-button, army.garrison-button
function withPlaceTexts(game: GameState, stands: readonly OffTableStand[], row: ArmyRow): ArmyRow {
  const first = stands.find(({ id }) => id === rowKey(row));
  const camp = campText(game, first);
  const support = supportText(first);
  return {
    ...row,
    ...(camp === undefined ? {} : { camp }),
    ...(support === undefined ? {} : { support }),
  };
}

// req: army.panel-army
function placeSection(game: GameState, stands: readonly OffTableStand[], place: OffTablePlace) {
  const here = stands.filter((stand) => stand.place === place);
  return {
    place,
    heading: countText(
      PLACE_LABELS[place],
      here.map(({ troop }) => troop),
    ),
    rows: armyRows(here).map((row) => withPlaceTexts(game, here, row)),
  };
}

// req: army.lost-section
function lostCampRow({ id, camp }: LostCamp): ArmyRow {
  return {
    name: CAMPS[camp].name,
    count: 1,
    details: `${pointsText(LOST_CAMP_HALF_POINTS)} each`,
    halfPoints: LOST_CAMP_HALF_POINTS,
    standIds: [id],
    button: "remove",
  };
}

// req: army.lost-section
/** "Lost: <n> stands, <points> of 16 points", the lost stands' rows and a row for each lost camp. */
function lostSection(game: GameState, army: Army): ArmySection {
  const stands = army.offTable.filter(({ place }) => place === "lost");
  const camps = army.lostCamps ?? [];
  const points = lostHalfPoints(game, army.seat) / 2;
  return {
    place: "lost",
    heading: `Lost: ${standsText(stands.length + camps.length)}, ${points} of ${VICTORY_LOST_POINTS} points`,
    rows: [...armyRows(stands), ...camps.map(lostCampRow)],
  };
}

// req: army.panel-army, army.lost-section
function armySections(game: GameState, army: Army | undefined): ArmySection[] {
  const offTable = army?.offTable ?? [];
  const lost = army === undefined ? [] : [lostSection(game, army)];
  const others = (["reserve", "aside", "garrison"] as const).map((place) =>
    placeSection(game, offTable, place),
  );
  return [...lost, ...others].filter(({ place, rows }) => place === "reserve" || rows.length > 0);
}

function troopsOnTable(game: GameState, seat: Seat): Troop[] {
  const theirs = new Set(
    game.units.filter((unit) => seatOfUnit(unit) === seat).flatMap(({ standIds }) => standIds),
  );
  return game.stands.flatMap(({ id, troop }) =>
    theirs.has(id) && troop !== undefined ? [troop] : [],
  );
}

function cardsText(army: Army | undefined): string | undefined {
  const cards = army?.list?.cards ?? [];
  const names = BATTLE_CARDS.filter(({ code }) => cards.includes(code)).map(({ name }) => name);
  return names.length === 0 ? undefined : `Battle cards: ${names.join(", ")}`;
}

// req: army.panel-army
function armyPart(game: GameState, { seat, name }: Player): ArmyPart {
  const army = armyOf(game, seat);
  const onTable = troopsOnTable(game, seat);
  if (army === undefined && onTable.length === 0) {
    return { kind: "none", seat, name, text: NO_ARMY_TEXT };
  }
  const listName = army?.list?.name;
  const cards = cardsText(army);
  return {
    kind: "army",
    seat,
    name,
    ...(listName === undefined ? {} : { listName }),
    ...(cards === undefined ? {} : { cards }),
    onTable: countText("On the table", onTable),
    sections: armySections(game, army),
  };
}

// req: army.panel-army
/** Each player's part of the "Armies" panel, in the players' order. */
export function armyParts(game: GameState): ArmyPart[] {
  return playersOf(game).map((player) => armyPart(game, player));
}

// req: army.victory
/**
 * "<player> meets the victory condition: <other> has lost <points>, and <player> <points>. It
 * counts at the end of a turn.", or undefined while nobody meets it.
 */
export function victoryText(game: GameState): string | undefined {
  const seat = victorSeat(game);
  const players = playersOf(game);
  const victor = players.find((player) => player.seat === seat);
  const other = players.find((player) => player.seat !== seat);
  if (victor === undefined || other === undefined) {
    return undefined;
  }
  const otherLost = pointsText(lostHalfPoints(game, other.seat));
  const victorLost = pointsText(lostHalfPoints(game, victor.seat));
  return `${victor.name} meets the victory condition: ${other.name} has lost ${otherLost}, and ${victor.name} ${victorLost}. It counts at the end of a turn.`;
}

// req: army.garrison-button
/** The player's first camp on the table, in the order of the game's stands, without a garrison. */
export function campToGarrison(game: GameState, seat: Seat): EntityId | undefined {
  const theirs = new Set(
    game.units.filter((unit) => seatOfUnit(unit) === seat).flatMap(({ standIds }) => standIds),
  );
  return game.stands.find(
    ({ id, camp }) => camp !== undefined && theirs.has(id) && garrisonOf(game, id) === undefined,
  )?.id;
}
