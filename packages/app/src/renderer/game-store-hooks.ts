import type { GameStore } from "@wargaming/core/game-store.ts";
import { canRedo as historyCanRedo, canUndo as historyCanUndo } from "@wargaming/core/history.ts";
import type { Deployment } from "@wargaming/core/model/deployment.ts";
import type { Roll } from "@wargaming/core/model/dice.ts";
import type { GameState, Stand, Table } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { categoryOf } from "@wargaming/core/model/terrain-kinds.ts";
import type { Unit } from "@wargaming/core/model/unit.ts";
import { useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";
import { standPlayerColour } from "#/logic/player-colours.ts";
import { isStandWarned } from "#/logic/unit-coherency.ts";
import type { AppliedStore } from "./applied-store.ts";
import { STAND_COLOUR } from "./colours.ts";

/**
 * What `select` reads from the game, the whole state without it. A component re-renders only when
 * that changes (applyCommand shares structure); a `select` that builds a list needs `useShallow`.
 */
export function useGame(store: GameStore): GameState;
export function useGame<T>(store: GameStore, select: (game: GameState) => T): T;
export function useGame<T>(store: GameStore, select?: (game: GameState) => T): GameState | T {
  return useSyncExternalStore(store.subscribe, () =>
    select === undefined ? store.getState() : select(store.getState()),
  );
}

export function useTable(store: GameStore): Table {
  return useGame(store, (game) => game.table);
}

// req: deploy.render
export function useDeployment(store: GameStore): Deployment | undefined {
  return useGame(store, (game) => game.deployment);
}

/** The stands' IDs in state order; stable while no stand is added or removed. */
export function useStandIds(store: GameStore): readonly EntityId[] {
  return useGame(
    store,
    useShallow((game) => game.stands.map(({ id }) => id)),
  );
}

// req: terrain.render
/** The terrain pieces' IDs in state order; stable while no piece is added or removed. */
export function useTerrainIds(store: GameStore): readonly EntityId[] {
  return useGame(
    store,
    useShallow((game) => game.terrain.map(({ id }) => id)),
  );
}

// req: terrain.render
/** One terrain piece by ID, or undefined once it is gone. */
export function useTerrainPiece(store: GameStore, id: EntityId): TerrainPiece | undefined {
  return useGame(store, (game) => game.terrain.find((piece) => piece.id === id));
}

// req: ground.stands
/** The hills in state order; stable while no hill changes, so other pieces don't re-render. */
export function useHills(store: GameStore): readonly TerrainPiece[] {
  return useGame(
    store,
    useShallow((game) => game.terrain.filter(({ kind }) => categoryOf(kind) === "hill")),
  );
}

/** One stand by ID, or undefined once it is gone. */
export function useStand(store: GameStore, id: EntityId): Stand | undefined {
  return useGame(store, (game) => game.stands.find((stand) => stand.id === id));
}

// req: unit.coherency-warning
/** Whether the stand's unit is a skirmish unit out of coherency in the game state. */
export function useIsWarned(store: GameStore, id: EntityId): boolean {
  return useGame(store, (game) => isStandWarned(game, id));
}

// req: player.base-colour
/** The colour of the stand's player, a string, so the stand re-renders only when it changes. */
export function usePlayerColour(store: GameStore, standId: EntityId): string {
  return useGame(store, (game) => standPlayerColour(game, standId) ?? STAND_COLOUR);
}

export type HistoryControls = { canUndo: boolean; canRedo: boolean };

// req: history.controls, online.disconnected, online.roll-wait
/** Whether the game has a step to undo and one to redo, and can be changed now, with no roll on its way. */
export function useHistory(store: AppliedStore): HistoryControls {
  const canUndo = useSyncExternalStore(
    store.subscribe,
    () => store.canChange() && !store.isRolling() && historyCanUndo(store.getHistory()),
  );
  const canRedo = useSyncExternalStore(
    store.subscribe,
    () => store.canChange() && !store.isRolling() && historyCanRedo(store.getHistory()),
  );
  return { canUndo, canRedo };
}

// req: online.roll-wait
/** Whether one's own roll is on its way. */
export function useIsRolling(store: AppliedStore): boolean {
  return useSyncExternalStore(store.subscribe, store.isRolling);
}

// req: player.menu
/** The game's players, in order. */
export function usePlayers(store: GameStore): readonly Player[] {
  return useGame(store, playersOf);
}

// req: select.menu
/** Whether the game has at least one unit. */
export function useHasUnits(store: GameStore): boolean {
  return useGame(store, (game) => game.units.length > 0);
}

// req: terrain-select.all
/** Whether the game has at least one terrain piece. */
export function useHasPieces(store: GameStore): boolean {
  return useGame(store, (game) => game.terrain.length > 0);
}

// req: dice.result, dice.log
/** The game's rolls, oldest first; stable while no roll is added or removed. */
export function useRolls(store: GameStore): readonly Roll[] {
  return useGame(store, (game) => game.rolls);
}

// req: token.discs
/** The IDs of the units with tokens, in state order; stable while that list doesn't change. */
export function useTokenUnitIds(store: GameStore): readonly EntityId[] {
  return useGame(
    store,
    useShallow((game) =>
      game.units.filter(({ tokens }) => tokens !== undefined).map(({ id }) => id),
    ),
  );
}

/** One unit by ID, or undefined once it is gone. */
export function useUnit(store: GameStore, id: EntityId): Unit | undefined {
  return useGame(store, (game) => game.units.find((unit) => unit.id === id));
}

// req: token.discs
/** The unit's stands in `standIds` order; stable while none of them changes. */
export function useUnitStands(store: GameStore, unit: Unit | undefined): readonly Stand[] {
  return useGame(
    store,
    useShallow((game) =>
      (unit?.standIds ?? []).flatMap((id) => game.stands.filter((stand) => stand.id === id)),
    ),
  );
}

// req: token.panel-clear
/** The game's units, in state order; stable while no unit changes. */
export function useGameUnits(store: GameStore): readonly Unit[] {
  return useGame(store, (game) => game.units);
}

// req: loose.render
/** The loose tokens' IDs in list order; stable while no token is added or removed. */
export function useLooseTokenIds(store: GameStore): readonly EntityId[] {
  return useGame(
    store,
    useShallow((game) => (game.looseTokens ?? []).map(({ id }) => id)),
  );
}

// req: loose.render
/** One loose token by ID, or undefined once it is gone. */
export function useLooseToken(store: GameStore, id: EntityId): LooseToken | undefined {
  return useGame(store, (game) => game.looseTokens?.find((token) => token.id === id));
}
