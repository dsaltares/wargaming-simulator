import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { type TablePasteArgs, TablePasteArgsSchema } from "@wargaming/core/commands/table-paste.ts";
import { roundMm, roundPosition } from "@wargaming/core/model/clamp.ts";
import { type GameId, gameOf } from "@wargaming/core/model/game-id.ts";
import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import type { PlanePoint, Point } from "@wargaming/core/model/geometry.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { findFreeOffset } from "@wargaming/core/model/placement.ts";
import { playersOf, seatOfUnit, withPlayer } from "@wargaming/core/model/players.ts";
import { clampTableOffset } from "@wargaming/core/model/table-offset.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { z } from "zod";
import { DEFAULT_SKIRMISH_MM } from "./formation-form.ts";
import { nextObjectiveNumber, objectiveNumbers } from "./loose-panel.ts";
import { rulesOf } from "./packs/rules.ts";
import { type Selection, unitHolding } from "./selection.ts";
import type { TerrainSelection } from "./terrain-selection.ts";
import { pastedName } from "./unit-names.ts";

export type PastedUnit = TablePasteArgs["units"][number];

// req: clip.storage, pack.clipboard
export const ClipboardSchema = z.strictObject({
  format: z.literal("wargaming-clipboard"),
  version: z.literal(1),
  game: z.literal("triumph").optional(),
  paste: TablePasteArgsSchema,
});

// req: pack.clipboard
/** The copies on the clipboard and the pack of the game they were copied in. */
export type ClipboardContents = { game: GameId; paste: TablePasteArgs };

// req: clip.storage, pack.clipboard
/** The clipboard stored in `text`; null when it is missing, not JSON or of another shape. */
export function readClipboard(text: string | null): ClipboardContents | null {
  if (text === null) {
    return null;
  }
  const decoded = decodeJson(ClipboardSchema, text);
  if (!decoded.ok) {
    return null;
  }
  const { game = "generic", paste } = decoded.value;
  return { game, paste };
}

// req: clip.storage, pack.clipboard
export function encodeClipboard({ game, paste }: ClipboardContents): string {
  const format = "wargaming-clipboard";
  return encodeJson(
    ClipboardSchema,
    game === "generic" ? { format, version: 1, paste } : { format, version: 1, game, paste },
  );
}

// req: pack.clipboard
/** The copies `game` may paste: none when the clipboard is empty or from another pack. */
export function usableClipboard(
  clipboard: ClipboardContents | null,
  game: GameState,
): TablePasteArgs | null {
  return clipboard !== null && clipboard.game === gameOf(game) ? clipboard.paste : null;
}

// req: clip.copy
/** Copies of what is selected, as the game holds them; null when nothing is. */
export function copySelection(
  game: GameState,
  selection: Selection,
  terrainSelection: TerrainSelection,
  { terrainMode }: { terrainMode: boolean },
): TablePasteArgs | null {
  const copy = terrainMode
    ? { units: [], terrain: selectedPieces(game, terrainSelection), looseTokens: [] }
    : copyOutsideTerrainMode(game, selection);
  const count = copy.units.length + copy.terrain.length + copy.looseTokens.length;
  return count === 0 ? null : copy;
}

function copyOutsideTerrainMode(game: GameState, selection: Selection): TablePasteArgs {
  switch (selection.kind) {
    case "units":
      return { units: selectedUnits(game, selection.ids), terrain: [], looseTokens: [] };
    case "stands":
      return { units: selectedStands(game, selection.ids), terrain: [], looseTokens: [] };
    case "loose":
      return { units: [], terrain: [], looseTokens: selectedTokens(game, selection.ids) };
  }
}

// req: clip.copy
function selectedUnits(game: GameState, ids: readonly EntityId[]): PastedUnit[] {
  return game.units
    .filter(({ id }) => ids.includes(id))
    .map((unit) => ({ unit, stands: standsById(game, unit.standIds) }));
}

// req: clip.stands
/** One skirmish unit holding the stands, named, owned and spaced as the first stand's unit. */
function selectedStands(game: GameState, ids: readonly EntityId[]): PastedUnit[] {
  const stands = standsById(game, ids);
  const [first] = stands;
  const owner = first === undefined ? undefined : unitHolding(game, first.id);
  if (owner === undefined) {
    return [];
  }
  const { chain, spread } =
    owner.formation.type === "skirmish" ? owner.formation : DEFAULT_SKIRMISH_MM;
  const unit: Unit = {
    id: owner.id,
    name: owner.name,
    formation: { type: "skirmish", chain, spread },
    standIds: stands.map(({ id }) => id),
  };
  return [{ unit: withPlayer(unit, seatOfUnit(owner)), stands }];
}

// req: clip.copy
function selectedTokens(game: GameState, ids: readonly EntityId[]): LooseToken[] {
  return (game.looseTokens ?? []).filter(({ id }) => ids.includes(id));
}

// req: clip.copy
function selectedPieces(game: GameState, ids: TerrainSelection): TerrainPiece[] {
  return game.terrain.filter(({ id }) => ids.includes(id));
}

/** The stands of the listed IDs, in that order, skipping any the game lacks. */
function standsById(game: GameState, ids: readonly EntityId[]): Stand[] {
  const byId = new Map(game.stands.map((stand) => [stand.id, stand]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

// req: player.paste, troop.paste-general
/**
 * The copies as `game` pastes them: each unit kept by the player of its seat, or given to the
 * game's first player when nobody has it, and no player given a second general.
 */
export function adaptedCopies(game: GameState, copies: TablePasteArgs): TablePasteArgs {
  const players = playersOf(game);
  const first = players[0]?.seat ?? 1;
  const units = copies.units.map(({ unit, stands }) => {
    const seat = seatOfUnit(unit);
    const kept = players.some((player) => player.seat === seat);
    return { unit: kept ? unit : withPlayer(unit, first), stands };
  });
  return { ...copies, units: rulesOf(game).pasted(game, units) };
}

// req: clip.paste, battle.place-aside
/**
 * The `table.paste` args for the clipboard pasted about `target` (whole mm): new IDs, free names
 * and objective numbers, units moved aside as a block (`findFreeOffset`, given `keeps`), pieces and
 * tokens clamped onto the table. "no-room" when no free offset fits the units.
 */
export function pastePlan(
  game: GameState,
  clipboard: TablePasteArgs,
  target: PlanePoint,
  { newId, keeps }: { newId: () => EntityId; keeps?: (stand: Stand) => boolean },
): TablePasteArgs | "no-room" {
  const offset = pasteOffset(clipboard, target);
  const units = placedUnits(game, renamedUnits(game, clipboard.units, newId), offset, keeps);
  if (units === null) {
    return "no-room";
  }
  const points = [...clipboard.terrain, ...clipboard.looseTokens].map(({ position }) => position);
  const by = points.length === 0 ? offset : clampTableOffset(game.table, points, offset);
  return {
    units,
    terrain: clipboard.terrain.map((piece) => ({
      ...piece,
      id: newId(),
      position: movedBy(piece.position, by),
    })),
    looseTokens: renumberedTokens(game, clipboard.looseTokens, newId).map((token) => ({
      ...token,
      position: movedBy(token.position, by),
    })),
  };
}

// req: clip.place
/** The target minus the centre of the box around every position, each axis rounded to whole mm. */
function pasteOffset(clipboard: TablePasteArgs, target: PlanePoint): Point {
  const positions = [
    ...clipboard.units.flatMap(({ stands }) => stands.map(({ position }) => position)),
    ...clipboard.terrain.map(({ position }) => position),
    ...clipboard.looseTokens.map(({ position }) => position),
  ];
  const xs = positions.map(({ x }) => x);
  const ys = positions.map(({ y }) => y);
  return {
    x: roundMm(target.x - (Math.min(...xs) + Math.max(...xs)) / 2),
    y: roundMm(target.y - (Math.min(...ys) + Math.max(...ys)) / 2),
  };
}

// req: clip.names, army.place-button
/** The units with free names, each taken before the next is named. */
export function freeNamed(game: GameState, units: readonly PastedUnit[]): PastedUnit[] {
  const taken = new Set(game.units.map(({ name }) => name));
  return units.map(({ unit, stands }) => {
    const name = pastedName(unit.name, taken);
    taken.add(name);
    return { unit: { ...unit, name }, stands };
  });
}

// req: clip.paste, clip.names
/** The units with new IDs for each unit and stand, and free names. */
function renamedUnits(
  game: GameState,
  units: readonly PastedUnit[],
  newId: () => EntityId,
): PastedUnit[] {
  return freeNamed(game, units).map(({ unit, stands }) => {
    const unitId = newId();
    const standIds = new Map(stands.map(({ id }) => [id, newId()]));
    return {
      unit: { ...unit, id: unitId, standIds: unit.standIds.map((id) => standIds.get(id) ?? id) },
      stands: stands.map((stand) => ({ ...stand, id: standIds.get(stand.id) ?? stand.id })),
    };
  });
}

// req: clip.place-units, army.place-where
/** The units' stands moved by `offset`, then by the first free offset as one block; null if none. */
export function placedUnits(
  game: GameState,
  units: readonly PastedUnit[],
  offset: Point,
  keeps?: (stand: Stand) => boolean,
): PastedUnit[] | null {
  const moved = units.map(({ unit, stands }) => ({
    unit,
    stands: stands.map((stand) => ({ ...stand, position: movedBy(stand.position, offset) })),
  }));
  const aside = findFreeOffset(
    game,
    moved.flatMap(({ stands }) => stands),
    keeps,
  );
  if (aside === null) {
    return null;
  }
  return moved.map(({ unit, stands }) => ({
    unit,
    stands: stands.map((stand) => ({ ...stand, position: movedBy(stand.position, aside) })),
  }));
}

// req: clip.paste, clip.numbers
/** The tokens with new IDs, objectives keeping a free number or taking the lowest free one. */
function renumberedTokens(
  game: GameState,
  tokens: readonly LooseToken[],
  newId: () => EntityId,
): LooseToken[] {
  const taken = objectiveNumbers(game);
  return tokens.map(({ number, ...token }) => {
    const pasted = { ...token, id: newId() };
    if (token.kind !== "objective" || number === undefined) {
      return number === undefined ? pasted : { ...pasted, number };
    }
    const free = taken.has(number) ? nextObjectiveNumber(taken) : number;
    if (free === undefined) {
      return pasted;
    }
    taken.add(free);
    return { ...pasted, number: free };
  });
}

function movedBy(position: Point, by: Point): Point {
  return { x: roundPosition(position.x + by.x), y: roundPosition(position.y + by.y) };
}
