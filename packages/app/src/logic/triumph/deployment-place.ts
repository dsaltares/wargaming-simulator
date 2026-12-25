import type { TablePasteArgs } from "@wargaming/core/commands/table-paste.ts";
import { baseHalfExtents, roundMm, roundPosition } from "@wargaming/core/model/clamp.ts";
import type { GameState, Stand, Table } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { SIDES, type Side } from "@wargaming/core/triumph/battle.ts";
import { SIDE_EDGES, sidePlayers } from "./battle-edges.ts";
import { deploymentShown } from "./deployment-text.ts";

const ZONE_DEPTH_MM = 160;
const FACING_ENEMY = { far: 1800, near: 0 } as const;
const TOUCH_MM = 0.05;

type Range = { min: number; max: number };

/** Where a row goes during deployment: turned to face the enemy, its target and what keeps it in place. */
export type DeploymentPlace = {
  row: TablePasteArgs;
  target: PlanePoint;
  keeps: (stand: Stand) => boolean;
};

/** The y of a side's edge and the range of y its zone covers. */
type EdgeLine = { edge: number; zone: Range };

function edgeLine(table: Table, side: Side): EdgeLine {
  const half = table.depth / 2;
  return SIDE_EDGES[side] === "far"
    ? { edge: half, zone: { min: half - ZONE_DEPTH_MM, max: half } }
    : { edge: -half, zone: { min: -half, max: -half + ZONE_DEPTH_MM } };
}

/** The x range of the centre third of the table, or of the whole table. */
function widthRange(table: Table, part: "third" | "table"): Range {
  const half = part === "third" ? table.width / 6 : table.width / 2;
  return { min: -half, max: half };
}

function within(min: number, max: number, { min: lo, max: hi }: Range): boolean {
  return min >= lo - TOUCH_MM && max <= hi + TOUCH_MM;
}

// req: battle.place-troops
/** Every stand in the zone: its footprint across the y of the zone and the x of the table. */
function inZone(table: Table, line: EdgeLine) {
  return ({ base, facing, position: { x, y } }: Stand) => {
    const { ex, ey } = baseHalfExtents(base, facing);
    return within(x - ex, x + ex, widthRange(table, "table")) && within(y - ey, y + ey, line.zone);
  };
}

// req: battle.place-camp
/** The camp's back on the edge and its footprint across `along`. */
function onEdge(line: EdgeLine, along: Range) {
  return ({ base, facing, position: { x, y } }: Stand) => {
    const { ex, ey } = baseHalfExtents(base, facing);
    const back = line.edge > 0 ? y + ey : y - ey;
    return Math.abs(back - line.edge) < TOUCH_MM && within(x - ex, x + ex, along);
  };
}

// req: battle.place-troops
/** The row turned by 1800 about (0, 0), so that its first stand is leftmost as the far player sees it. */
function turnedRow(row: TablePasteArgs): TablePasteArgs {
  return {
    ...row,
    units: row.units.map(({ unit, stands }) => ({
      unit,
      stands: stands.map((stand) => ({
        ...stand,
        position: { x: roundPosition(-stand.position.x), y: roundPosition(-stand.position.y) },
        facing: (stand.facing + 1800) % 3600,
      })),
    })),
  };
}

/** The offsets by which every stand's footprint stays within `xs` and `ys`. */
function offsetRanges(stands: readonly Stand[], xs: Range, ys: Range): { x: Range; y: Range } {
  let x: Range = { min: -Infinity, max: Infinity };
  let y: Range = { min: -Infinity, max: Infinity };
  for (const { base, facing, position } of stands) {
    const { ex, ey } = baseHalfExtents(base, facing);
    x = {
      min: Math.max(x.min, xs.min + ex - position.x),
      max: Math.min(x.max, xs.max - ex - position.x),
    };
    y = {
      min: Math.max(y.min, ys.min + ey - position.y),
      max: Math.min(y.max, ys.max - ey - position.y),
    };
  }
  return { x, y };
}

/** The whole mm in `range` nearest `value`. */
function nearestWholeMm(value: number, { min, max }: Range): number {
  return roundMm(Math.min(Math.max(roundMm(value), Math.ceil(min)), Math.floor(max)));
}

function rowStands(row: TablePasteArgs): Stand[] {
  return row.units.flatMap(({ stands }) => stands);
}

type PlaceInput = { table: Table; side: Side; row: TablePasteArgs; focus: PlanePoint };

// req: battle.place-troops
function troopPlace({ table, side, row, focus }: PlaceInput): DeploymentPlace {
  const line = edgeLine(table, side);
  const range = offsetRanges(rowStands(row), widthRange(table, "table"), line.zone);
  return {
    row,
    target: { x: nearestWholeMm(focus.x, range.x), y: nearestWholeMm(focus.y, range.y) },
    keeps: inZone(table, line),
  };
}

// req: battle.place-camp
function campPlace(
  { table, side, row, focus }: PlaceInput,
  { late }: { late: boolean },
): DeploymentPlace {
  const line = edgeLine(table, side);
  const along = widthRange(table, late ? "table" : "third");
  const range = offsetRanges(rowStands(row), along, line.zone);
  const y = line.edge > 0 ? range.y.max : range.y.min;
  return {
    row,
    target: { x: nearestWholeMm(focus.x, range.x), y: roundPosition(y) },
    keeps: onEdge(line, along),
  };
}

function sideOf(game: GameState, seat: Seat): Side | undefined {
  const sides = sidePlayers(playersOf(game));
  return sides === null ? undefined : SIDES.find((side) => sides[side].seat === seat);
}

// req: battle.place-troops, battle.place-camp, battle.place-aside
/**
 * Where the row of troops or the camp of `seat`'s player goes while the "Deployment" card shows:
 * facing the enemy, nearest the focus in their zone or on their edge. Null when the card doesn't
 * show or the player has no edge.
 */
export function deploymentPlace(
  game: GameState,
  seat: Seat,
  row: TablePasteArgs,
  focus: PlanePoint,
): DeploymentPlace | null {
  const shown = deploymentShown(game);
  const side = sideOf(game, seat);
  if (shown === null || side === undefined) {
    return null;
  }
  const facing = FACING_ENEMY[SIDE_EDGES[side]];
  const input = { table: game.table, side, row: facing === 0 ? row : turnedRow(row), focus };
  const isCamp = rowStands(row).some((stand) => stand.camp !== undefined);
  return isCamp
    ? campPlace(input, { late: shown.battle.lateCamps.includes(side) })
    : troopPlace(input);
}
