import type { GameStore } from "@wargaming/core/game-store.ts";
import { canRedo as historyCanRedo, canUndo as historyCanUndo } from "@wargaming/core/history.ts";
import type { Deployment } from "@wargaming/core/model/deployment.ts";
import type { Roll } from "@wargaming/core/model/dice.ts";
import type { Stand, Table } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { categoryOf } from "@wargaming/core/model/terrain-kinds.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { standPlayerColour } from "#/logic/player-colours.ts";
import { isStandWarned } from "#/logic/unit-coherency.ts";
import { STAND_COLOUR } from "./colours.ts";

// Each selector returns a value that keeps its identity until the part it reads changes
// (applyCommand shares structure), so a component re-renders only for its own slice.

export function useTable(store: GameStore): Table {
  return useSyncExternalStore(store.subscribe, () => store.getState().table);
}

// req: deploy.render
export function useDeployment(store: GameStore): Deployment | undefined {
  return useSyncExternalStore(store.subscribe, () => store.getState().deployment);
}

const ID_SEPARATOR = " "; // IDs never contain spaces (state.ids)

/** The stands' IDs in state order; stable while no stand is added or removed. */
export function useStandIds(store: GameStore): readonly EntityId[] {
  const key = useSyncExternalStore(store.subscribe, () =>
    store
      .getState()
      .stands.map(({ id }) => id)
      .join(ID_SEPARATOR),
  );
  return key === "" ? [] : key.split(ID_SEPARATOR);
}

// req: terrain.render
/** The terrain pieces' IDs in state order; stable while no piece is added or removed. */
export function useTerrainIds(store: GameStore): readonly EntityId[] {
  const key = useSyncExternalStore(store.subscribe, () =>
    store
      .getState()
      .terrain.map(({ id }) => id)
      .join(ID_SEPARATOR),
  );
  return key === "" ? [] : key.split(ID_SEPARATOR);
}

// req: terrain.render
/** One terrain piece by ID, or undefined once it is gone. */
export function useTerrainPiece(store: GameStore, id: EntityId): TerrainPiece | undefined {
  const select = useCallback(
    () => store.getState().terrain.find((piece) => piece.id === id),
    [store, id],
  );
  return useSyncExternalStore(store.subscribe, select);
}

const NO_HILLS: readonly TerrainPiece[] = [];

function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

// req: ground.stands
/** The hills in state order; stable while no hill changes, so other pieces don't re-render. */
export function useHills(store: GameStore): readonly TerrainPiece[] {
  const last = useRef(NO_HILLS);
  const select = useCallback(() => {
    const hills = store.getState().terrain.filter(({ kind }) => categoryOf(kind) === "hill");
    if (!sameItems(hills, last.current)) {
      last.current = hills;
    }
    return last.current;
  }, [store]);
  return useSyncExternalStore(store.subscribe, select);
}

/** One stand by ID, or undefined once it is gone. */
export function useStand(store: GameStore, id: EntityId): Stand | undefined {
  const select = useCallback(
    () => store.getState().stands.find((stand) => stand.id === id),
    [store, id],
  );
  return useSyncExternalStore(store.subscribe, select);
}

// req: unit.coherency-warning
/** Whether the stand's unit is a skirmish unit out of coherency in the game state. */
export function useIsWarned(store: GameStore, id: EntityId): boolean {
  const select = useCallback(() => isStandWarned(store.getState(), id), [store, id]);
  return useSyncExternalStore(store.subscribe, select);
}

// req: player.base-colour
/** The colour of the stand's player, a string, so the stand re-renders only when it changes. */
export function usePlayerColour(store: GameStore, standId: EntityId): string {
  const select = useCallback(
    () => standPlayerColour(store.getState(), standId) ?? STAND_COLOUR,
    [store, standId],
  );
  return useSyncExternalStore(store.subscribe, select);
}

export type HistoryControls = { canUndo: boolean; canRedo: boolean };

// req: history.controls
/** Whether the game has a step to undo and one to redo. */
export function useHistory(store: GameStore): HistoryControls {
  const canUndo = useSyncExternalStore(store.subscribe, () => historyCanUndo(store.getHistory()));
  const canRedo = useSyncExternalStore(store.subscribe, () => historyCanRedo(store.getHistory()));
  return { canUndo, canRedo };
}

// req: player.menu
/** The game's players, in order. */
export function usePlayers(store: GameStore): readonly Player[] {
  return useSyncExternalStore(store.subscribe, () => playersOf(store.getState()));
}

// req: select.menu
/** Whether the game has at least one unit. */
export function useHasUnits(store: GameStore): boolean {
  return useSyncExternalStore(store.subscribe, () => store.getState().units.length > 0);
}

// req: terrain-select.all
/** Whether the game has at least one terrain piece. */
export function useHasPieces(store: GameStore): boolean {
  return useSyncExternalStore(store.subscribe, () => store.getState().terrain.length > 0);
}

// req: dice.result, dice.log
/** The game's rolls, oldest first; stable while no roll is added or removed. */
export function useRolls(store: GameStore): readonly Roll[] {
  return useSyncExternalStore(store.subscribe, () => store.getState().rolls);
}

// req: token.discs
/** The IDs of the units with tokens, in state order; stable while that list doesn't change. */
export function useTokenUnitIds(store: GameStore): readonly EntityId[] {
  const key = useSyncExternalStore(store.subscribe, () =>
    store
      .getState()
      .units.filter(({ tokens }) => tokens !== undefined)
      .map(({ id }) => id)
      .join(ID_SEPARATOR),
  );
  return key === "" ? [] : key.split(ID_SEPARATOR);
}

/** One unit by ID, or undefined once it is gone. */
export function useUnit(store: GameStore, id: EntityId): Unit | undefined {
  const select = useCallback(
    () => store.getState().units.find((unit) => unit.id === id),
    [store, id],
  );
  return useSyncExternalStore(store.subscribe, select);
}

const NO_STANDS: readonly Stand[] = [];

// req: token.discs
/** The unit's stands in `standIds` order; stable while none of them changes. */
export function useUnitStands(store: GameStore, unit: Unit | undefined): readonly Stand[] {
  const last = useRef(NO_STANDS);
  const select = useCallback(() => {
    const { stands } = store.getState();
    const members = (unit?.standIds ?? []).flatMap((id) => stands.filter((s) => s.id === id));
    if (!sameItems(members, last.current)) {
      last.current = members;
    }
    return last.current;
  }, [store, unit]);
  return useSyncExternalStore(store.subscribe, select);
}

// req: token.panel-clear
/** The game's units, in state order; stable while no unit changes. */
export function useGameUnits(store: GameStore): readonly Unit[] {
  return useSyncExternalStore(store.subscribe, () => store.getState().units);
}

// req: loose.render
/** The loose tokens' IDs in list order; stable while no token is added or removed. */
export function useLooseTokenIds(store: GameStore): readonly EntityId[] {
  const key = useSyncExternalStore(store.subscribe, () =>
    (store.getState().looseTokens ?? []).map(({ id }) => id).join(ID_SEPARATOR),
  );
  return key === "" ? [] : key.split(ID_SEPARATOR);
}

// req: loose.render
/** One loose token by ID, or undefined once it is gone. */
export function useLooseToken(store: GameStore, id: EntityId): LooseToken | undefined {
  const select = useCallback(
    () => store.getState().looseTokens?.find((token) => token.id === id),
    [store, id],
  );
  return useSyncExternalStore(store.subscribe, select);
}
