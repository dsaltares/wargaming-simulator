import type { GameId } from "@wargaming/core/model/game-id.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { nanoid } from "nanoid";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import "#/index.css";
import { Toaster } from "#/components/ui/sonner.tsx";
import type { RandomSource } from "#/logic/dice-draw.ts";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { isMac } from "#/logic/platform.ts";
import { playerChoice } from "#/logic/player-field.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import type { TroopOrCamp } from "#/logic/triumph/troop-form.ts";
import type { GroupSpec, UnitSpec } from "#/logic/unit-form.ts";
import { defaultUnitName } from "#/logic/unit-names.ts";
import { createAddUnitStore } from "#/renderer/add-unit-store.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import {
  type ClipboardStorage,
  type ClipboardStore,
  createClipboardStore,
  memoryStorage,
} from "#/renderer/clipboard-store.ts";
import { createDiceStore, type DiceStore, useDiceOpen } from "#/renderer/dice-store.ts";
import { createDragStore, type DragStore } from "#/renderer/drag-store.ts";
import { browserPlatform, type ShellShortcuts } from "#/renderer/game-keys-edge.ts";
import {
  type HistoryControls,
  useHasPieces,
  useHasUnits,
  useHistory,
  usePlayers,
  useTerrainPiece,
} from "#/renderer/game-store-hooks.ts";
import { createLastPlayerStore, type LastPlayerStore } from "#/renderer/last-player-store.ts";
import { MatTexturesProvider } from "#/renderer/mat-texture-context.tsx";
import { createMatTextures, type MatTextures } from "#/renderer/mat-textures.ts";
import { createMeasureStore, type MeasureStore } from "#/renderer/measure-store.ts";
import { useMeasureTool } from "#/renderer/measure-store-hooks.ts";
import {
  createSelectionStore,
  deleteSelected,
  followGame,
  type SelectionStore,
} from "#/renderer/selection-store.ts";
import {
  useCoversOnePlayer,
  useHasSelectedUnit,
  useHasSelection,
  useMarkedSeat,
  useSelectedStandCount,
  useSelectedUnit,
} from "#/renderer/selection-store-hooks.ts";
import {
  createShowDeploymentStore,
  type ShowDeploymentStore,
} from "#/renderer/show-deployment-store.ts";
import { createSnapStore, type SnapStore } from "#/renderer/snap-store.ts";
import { TableView } from "#/renderer/table-view.tsx";
import { createModelCache, type LoadModel } from "#/renderer/terrain/model-cache.ts";
import { TerrainModelsProvider } from "#/renderer/terrain/model-cache-context.tsx";
import { createTerrainModelLoader } from "#/renderer/terrain/model-loader.ts";
import {
  createTerrainStore,
  deleteSelectedPieces,
  followGame as followTerrain,
  selectAllPieces,
  selectPieces,
  startDrawing,
  type TerrainStore,
} from "#/renderer/terrain-store.ts";
import {
  useHasPieceSelection,
  useIsDrawing,
  useOnlySelectedPiece,
  useTerrainMode,
} from "#/renderer/terrain-store-hooks.ts";
import { createTokensStore, type TokensStore, useTokensOpen } from "#/renderer/tokens-store.ts";
import {
  type ArmiesStore,
  createArmiesStore,
  followGame as followArmies,
  useArmiesOpen,
} from "#/renderer/triumph/armies-store.ts";
import {
  type BattleWizardStore,
  createBattleWizardStore,
} from "#/renderer/triumph/battle-wizard-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { TroopTexturesProvider } from "#/renderer/triumph/troop-texture-context.tsx";
import { createTroopTextures, type TroopTextures } from "#/renderer/triumph/troop-textures.ts";
import { createUnitsStore, type UnitsStore } from "#/renderer/units-store.ts";
import { supportsWebgl2, WEBGL_MISSING_MESSAGE } from "#/renderer/webgl.ts";
import { ThemeProvider } from "#/theme/theme-provider.tsx";
import { addTerrainAtFocus } from "./add-terrain.ts";
import { addUnitAtFocus, NO_ROOM_MESSAGE } from "./add-unit.ts";
import { type AppStore, createAppStore } from "./app-store.ts";
import { type AutosaveStorage, attachAutosave } from "./autosave.ts";
import {
  type ClipboardMenuProps,
  type CopyOutcome,
  copySelected,
  cutSelected,
  PASTE_NO_ROOM_MESSAGE,
  pasteClipboard,
  STORAGE_FULL_MESSAGE,
  useClipboardState,
} from "./clipboard.ts";
import { attachDiceDismiss } from "./dice-dismiss.ts";
import { DicePanel } from "./dice-panel.tsx";
import { DiscardDialog } from "./discard-dialog.tsx";
import type { SelectMenuProps } from "./edit-menu.tsx";
import { type EditablePiece, isEditable } from "./edit-terrain-dialog.tsx";
import {
  handOverSelected,
  reformUnit,
  removeCasualties,
  renameUnit,
  setGeneral,
  standsOf,
  ungroupUnit,
} from "./edit-unit.ts";
import type { EditUnitSubmenuProps } from "./edit-unit-submenu.tsx";
import { BROWSER_FILES, type GameFiles } from "./file-io.ts";
import {
  type GameActionStores,
  loadGame,
  newGame,
  requestReplace,
  saveGame,
} from "./game-actions.ts";
import type { GameMenuActions } from "./game-menu.tsx";
import { groupSelected, selectedStands } from "./group-selected.ts";
import { NewGameDialog } from "./new-game-dialog.tsx";
import { attachPanelWidthRule } from "./panel-width-rule.ts";

type SidePanelStores = { dice: DiceStore; tokens: TokensStore; armies: ArmiesStore };

import type { PlayerSubmenuProps } from "./player-submenu.tsx";
import { cryptoRandom } from "./random.ts";
import { installTestBridge } from "./test-bridge.ts";
import { TokensPanel } from "./tokens-panel.tsx";
import { type EditTerrainControls, type TerrainControls, Toolbar } from "./toolbar.tsx";
import { addTroopsInPlace } from "./triumph/add-troops.ts";
import { ArmiesPanel } from "./triumph/armies-panel.tsx";
import { DeploymentCard } from "./triumph/deployment-card.tsx";
import { useTakeOffSubmenu } from "./triumph/take-off-submenu.tsx";

type AppProps = {
  /** The game to show; a new game when omitted. Tests pass their own to apply commands. */
  store?: AppStore;
  /** The camera's view state; a fresh one when omitted. Tests pass their own to read it. */
  camera?: CameraStore;
  /** The selection's view state; a fresh one when omitted. */
  selection?: SelectionStore;
  /** The chosen units; loaded from this browser when omitted. */
  units?: UnitsStore;
  /** Whether drags snap; loaded from this browser when omitted. */
  snap?: SnapStore;
  /** Whether the deployment is shown; loaded from this browser when omitted. */
  showDeployment?: ShowDeploymentStore;
  /** The measure state; measure mode off when omitted. */
  measure?: MeasureStore;
  /** The platform name, as the browser reports it; the browser's own when omitted. */
  platform?: string;
  /** Downloads, the file picker and the clock; the browser's own when omitted. Tests pass fakes. */
  files?: GameFiles;
  /** Where the clipboard is kept; an empty one living as long as the page when omitted. */
  clipboard?: ClipboardStorage;
  /** Where every change is autosaved; no autosave when omitted, as in browser tests. */
  autosave?: AutosaveStorage;
  /** Shown once on mount: why the autosaved game wasn't restored. */
  restoreMessage?: string;
  /** Whether the player prefers reduced motion; the browser's setting when omitted. Tests pass one. */
  prefersReducedMotion?: () => boolean;
  /** Where dice results are drawn from; the browser's cryptographic source when omitted. Tests pass fakes. */
  random?: RandomSource;
  /** The page's mat texture cache; one loading from `public/mats/` when omitted. Tests pass fakes. */
  matTextures?: MatTextures;
  /** The page's troop art cache; one loading from `public/triumph/` when omitted. Tests pass fakes. */
  troopTextures?: TroopTextures;
  /** Loads a terrain model or scattered item; from `public/terrain/models/` when omitted. */
  terrainModels?: LoadModel;
};

type WorkspaceProps = {
  store: AppStore;
  camera: CameraStore;
  selection: SelectionStore;
  units: UnitsStore;
  snap: SnapStore;
  showDeployment: ShowDeploymentStore;
  measure: MeasureStore;
  terrain: TerrainStore;
  drag: DragStore;
  dice: DiceStore;
  tokens: TokensStore;
  armies: ArmiesStore;
  clipboard: ClipboardStore;
  platform: string;
  files: GameFiles;
  prefersReducedMotion?: () => boolean;
  random: RandomSource;
};

const NO_HISTORY_CONTROLS: HistoryControls = { canUndo: false, canRedo: false };

// req: table.webgl-missing
/** The whole page when the browser can't draw 3D: the message alone, no toolbar. */
function WebglMissing() {
  return (
    <main className="flex h-dvh w-full items-center justify-center p-6 text-center">
      <p role="alert">{WEBGL_MISSING_MESSAGE}</p>
    </main>
  );
}

// req: shell.toolbar, table.render, camera.reset, unit.add-place, unit.no-room, delete.selected, measure.mode
// req: unit.group-dialog
// req: measure.exclusive
// req: unit.edit-menu, troop.menu
/** The "Edit unit" menu's unit and actions: enabled for exactly one unit outside measure mode. */
function useEditUnit(
  { store, selection }: Pick<WorkspaceProps, "store" | "selection">,
  measureOn: boolean,
): EditUnitSubmenuProps {
  const selected = useSelectedUnit(selection, store);
  return {
    unit: measureOn ? null : selected,
    standsOf: (unit) => standsOf(store, unit),
    onRename: (unit, name) => renameUnit(store, unit.id, name),
    onReform: (unit, reform) => {
      const result = reformUnit(store, unit.id, reform);
      if (!result.ok && result.error.code === "no-room") {
        toast(NO_ROOM_MESSAGE);
      }
    },
    onCasualties: (unit, count) => removeCasualties(store, unit, count),
    onUngroup: (unit) => ungroupUnit({ store, selection }, unit),
    onSetGeneral: (stand, general) => setGeneral(store, stand.id, general),
  };
}

// req: player.menu
/** The "Player" submenu: enabled for at least one selected unit outside measure mode. */
function usePlayerSubmenu(
  stores: Pick<WorkspaceProps, "store" | "selection">,
  measureOn: boolean,
): PlayerSubmenuProps {
  const { store, selection } = stores;
  const hasUnit = useHasSelectedUnit(selection, store);
  return {
    enabled: hasUnit && !measureOn,
    players: usePlayers(store),
    marked: useMarkedSeat(selection, store),
    onChoose: (seat) => handOverSelected(stores, seat),
  };
}

// req: unit.edit-menu, player.menu, army.menu
/** The "Edit" menu's "Edit unit", "Player" and "Take off the table" submenus. */
function useUnitMenus(stores: Pick<WorkspaceProps, "store" | "selection">, measureOn: boolean) {
  return {
    editUnit: useEditUnit(stores, measureOn),
    player: usePlayerSubmenu(stores, measureOn),
    takeOff: useTakeOffSubmenu(stores, measureOn),
  };
}

// req: unit.group-dialog
/** Whether "Group" is enabled: two stands or more, all of one player, outside measure mode. */
function useCanGroup(
  { store, selection }: Pick<WorkspaceProps, "store" | "selection">,
  measureOn: boolean,
): boolean {
  const count = useSelectedStandCount(selection, store);
  const onePlayer = useCoversOnePlayer(selection, store);
  return count >= 2 && onePlayer && !measureOn;
}

type GameMenuWiring = {
  game: GameMenuActions;
  newGameOpen: boolean;
  setNewGameOpen: (open: boolean) => void;
  onCreate: (game: GameId, setUpBattle: boolean) => void;
  onSave: () => void;
  onLoad: () => void;
  /** The replacing action waiting on "Discard unsaved changes?"; null with the dialog closed. */
  pending: (() => void) | null;
  onDiscard: () => void;
  onCancel: () => void;
};

// req: pack.new-dialog, pack.new-game, file.new-game, deploy.show
/** Starts a new game of `game`, showing its deployment when it has one. */
function createGame(stores: GameActionStores, showDeployment: ShowDeploymentStore, game: GameId) {
  const initial = newGameFor(PACKS[game], nanoid);
  newGame(stores, initial);
  if (initial.deployment !== undefined) {
    showDeployment.setShown(true);
  }
}

// req: file.menu, file.save, file.load, file.new-game, file.unsaved, pack.new-dialog, pack.new-dialog-setup
/**
 * What the "Game" menu, Ctrl+S and Ctrl+O do, and the discard and "New game" dialogs they may open;
 * "Create" opens the "Set up battle" wizard on the new game when asked to.
 */
function useGameMenu(
  stores: GameActionStores,
  {
    files,
    platform,
    showDeployment,
  }: Pick<WorkspaceProps, "files" | "platform" | "showDeployment">,
  battleWizard: BattleWizardStore,
): GameMenuWiring {
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [newGameOpen, setNewGameOpen] = useState(false);
  const askDiscard = (action: () => void) => setPending(() => action);
  const onSave = () => saveGame(stores.store, files);
  // After "Discard" the picker opens from the dialog's click handler: a user activation.
  const onLoad = () =>
    requestReplace(stores.store, () => void loadGame(stores, files, toast), askDiscard);
  return {
    game: {
      onNewGame: () => requestReplace(stores.store, () => setNewGameOpen(true), askDiscard),
      onSaveGame: onSave,
      onLoadGame: onLoad,
      mac: isMac(platform),
    },
    newGameOpen,
    setNewGameOpen,
    onCreate: (game, setUpBattle) => {
      createGame(stores, showDeployment, game);
      battleWizard.setOpen(setUpBattle);
    },
    onSave,
    onLoad,
    pending,
    onDiscard: () => {
      setPending(null);
      pending?.();
    },
    onCancel: () => setPending(null),
  };
}

type SelectionStores = Pick<WorkspaceProps, "store" | "selection" | "terrain" | "platform">;

// req: select.menu, terrain-select.all, terrain-mode.exclusive
/**
 * What the "Select" menu does: it reads neither the measure store nor the drag; in terrain mode it
 * selects pieces and never a unit.
 */
function useSelectMenu(
  { store, selection, terrain, platform }: SelectionStores,
  terrainOn: boolean,
): SelectMenuProps {
  const hasUnits = useHasUnits(store);
  const hasPieces = useHasPieces(store);
  const hasStandSelection = useHasSelection(selection);
  const hasPieceSelection = useHasPieceSelection(terrain);
  return {
    canSelectAll: terrainOn ? hasPieces : hasUnits,
    hasSelection: terrainOn ? hasPieceSelection : hasStandSelection,
    mac: isMac(platform),
    onSelectAll: () =>
      terrain.getState().mode
        ? selectAllPieces(terrain, store)
        : selection.dispatch({ type: "all", unitIds: store.getState().units.map(({ id }) => id) }),
    onDeselectAll: () =>
      terrain.getState().mode
        ? selectPieces(terrain, { type: "cleared" })
        : selection.dispatch({ type: "cleared" }),
  };
}

// req: delete.selected, terrain-delete.selected
/** The "Delete" button: the selected pieces in terrain mode, else the selected units or stands. */
function useDelete(
  { store, selection, terrain }: SelectionStores,
  terrainOn: boolean,
  measureOn: boolean,
): { canDelete: boolean; onDelete: () => void } {
  const hasStandSelection = useHasSelection(selection);
  const hasPieceSelection = useHasPieceSelection(terrain);
  return {
    canDelete: terrainOn ? hasPieceSelection : hasStandSelection && !measureOn,
    onDelete: () =>
      terrain.getState().mode
        ? deleteSelectedPieces(terrain, store)
        : deleteSelected(selection, store),
  };
}

// req: terrain-mode.toggle, terrain-mode.switch, gallery.place, gallery.path, terrain-edit.dialog
/** Whether terrain mode is on, what turns it on or off, what adds a piece from the gallery, and what resizes one. */
function useTerrainSwitch(
  modes: Pick<WorkspaceProps, "store" | "camera" | "terrain" | "selection" | "measure">,
): TerrainControls & { leave: () => void } {
  return {
    on: useTerrainMode(modes.terrain),
    onToggle: () => switchTerrainMode(modes, !modes.terrain.getState().mode),
    enter: () => switchTerrainMode(modes, true),
    leave: () => switchTerrainMode(modes, false),
    onAdd: (piece) => addTerrainAtFocus(modes, piece),
    onDraw: (kind, width) => startDrawing(modes.terrain, kind, width),
    edit: useEditTerrain(modes),
  };
}

// req: terrain-edit.dialog
/** The one selected area or path in terrain mode, and what resizes it. */
function useEditTerrain({
  store,
  terrain,
}: Pick<WorkspaceProps, "store" | "terrain">): EditTerrainControls {
  const piece = useTerrainPiece(store, useOnlySelectedPiece(terrain) ?? "");
  return {
    piece: isEditable(piece) ? piece : null,
    onResize: (resized: EditablePiece, size) =>
      store.dispatch({ type: "terrain.resize", args: { terrainId: resized.id, size } }),
  };
}

function toastCopyOutcome(outcome: CopyOutcome): void {
  if (outcome === "storage-full") {
    toast(STORAGE_FULL_MESSAGE);
  }
}

type ClipboardWiring = Pick<
  WorkspaceProps,
  "store" | "selection" | "terrain" | "clipboard" | "camera" | "measure"
>;

// req: clip.place-units
/** Pastes about `at`, or the camera's focus, saying so when there is no room for the units. */
function pasteAt(stores: ClipboardWiring, at: PlanePoint | null): void {
  if (pasteClipboard(stores, at ?? stores.camera.getParams().focus) === "no-room") {
    toast(PASTE_NO_ROOM_MESSAGE);
  }
}

// req: clip.menu, clip.copy, clip.cut, clip.paste, clip.storage-full
/** The "Clipboard" items: off in measure mode or while a path is drawn; "Paste" goes to the focus. */
function useClipboardMenu(stores: ClipboardWiring, measureOn: boolean): ClipboardMenuProps {
  const { canCopy, canPaste } = useClipboardState(stores);
  const drawing = useIsDrawing(stores.terrain);
  const off = measureOn || drawing;
  return {
    canCopy: canCopy && !off,
    canPaste: canPaste && !off,
    onCut: () => toastCopyOutcome(cutSelected(stores)),
    onCopy: () => toastCopyOutcome(copySelected(stores)),
    onPaste: () => pasteAt(stores, null),
  };
}

// req: clip.keys, clip.place
/**
 * Ctrl+X, C and V do what the "Clipboard" items do, each left to the browser while its item is
 * disabled; Ctrl+V pastes about the point under the pointer, else the camera's focus.
 */
function clipboardKeys(
  stores: ClipboardWiring,
  { canCopy, canPaste, onCut, onCopy }: ClipboardMenuProps,
): Pick<ShellShortcuts, "onCut" | "onCopy" | "onPaste"> {
  return {
    onCut: canCopy ? onCut : undefined,
    onCopy: canCopy ? onCopy : undefined,
    onPaste: canPaste ? (at) => pasteAt(stores, at) : undefined,
  };
}

type EditMenuWiring = {
  clipboard: ClipboardMenuProps;
  select: SelectMenuProps;
  canDelete: boolean;
  onDelete: () => void;
};

// req: clip.menu, select.menu, delete.selected
/** What the "Edit" menu's "Clipboard" and "Select" sections and "Delete" do. */
function useEditMenu(
  props: WorkspaceProps,
  terrainOn: boolean,
  measureOn: boolean,
): EditMenuWiring {
  const { store, selection, terrain, platform } = props;
  const selectionStores = { store, selection, terrain, platform };
  return {
    clipboard: useClipboardMenu(props, measureOn),
    select: useSelectMenu(selectionStores, terrainOn),
    ...useDelete(selectionStores, terrainOn, measureOn),
  };
}

type PanelToggles = {
  diceOpen: boolean;
  onToggleDice: () => void;
  tokensOpen: boolean;
  onToggleTokens: () => void;
  armiesOpen: boolean;
  /** What "Armies…" opens. */
  armies: ArmiesStore;
};

// req: dice.panel, token.panel, army.panel
/** Whether the dice, Tokens and Armies panels are open, and what opens or closes each. */
function usePanelToggles({
  dice,
  tokens,
  armies,
}: Pick<WorkspaceProps, "dice" | "tokens" | "armies">): PanelToggles {
  return {
    diceOpen: useDiceOpen(dice),
    onToggleDice: dice.toggle,
    tokensOpen: useTokensOpen(tokens),
    onToggleTokens: tokens.toggle,
    armiesOpen: useArmiesOpen(armies),
    armies,
  };
}

// req: dice.panel-dismiss
/** The 3D view's landmark: while the Dice panel is open, a press on it or Escape closes the panel. */
function ViewLandmark({ dice, children }: { dice: DiceStore; children: ReactNode }) {
  const view = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = view.current;
    return element === null ? undefined : attachDiceDismiss(element, window, dice).dispose;
  }, [dice]);
  return (
    <main ref={view} aria-label="3D view" className="absolute inset-0">
      {children}
    </main>
  );
}

// req: dice.panel, token.panel, army.panel
/** Over the 3D view's right side: the Tokens or Armies panel, then the dice panel, each when open. */
function SidePanels(props: WorkspaceProps & { panels: PanelToggles }) {
  const { store, selection, tokens, armies, dice, camera, random, panels } = props;
  return (
    <div className="absolute inset-y-0 right-0 flex">
      {panels.tokensOpen ? (
        <TokensPanel store={store} selection={selection} tokens={tokens} camera={camera} />
      ) : null}
      {panels.armiesOpen ? (
        <ArmiesPanel store={store} camera={camera} selection={selection} armies={armies} />
      ) : null}
      {panels.diceOpen ? (
        <DicePanel store={store} dice={dice} camera={camera} random={random} />
      ) : null}
    </div>
  );
}

// req: unit.group-dialog, unit.no-room
function groupOrWarn(stores: Pick<WorkspaceProps, "store" | "selection">, group: GroupSpec): void {
  const result = groupSelected(stores, group);
  if (!result.ok && result.error.code === "no-room") {
    toast(NO_ROOM_MESSAGE);
  }
}

// req: unit.add-place, unit.no-room
function addUnitOrWarn(
  stores: Pick<WorkspaceProps, "store" | "camera" | "selection">,
  unit: UnitSpec,
): void {
  if (!addUnitAtFocus(stores, unit)) {
    toast(NO_ROOM_MESSAGE);
  }
}

// req: troop.add, troop.add-place, camp.add-place
function addTroopsOrWarn(
  stores: Pick<WorkspaceProps, "store" | "camera" | "selection">,
  adds: TroopOrCamp,
): void {
  if (!addTroopsInPlace(stores, adds)) {
    toast(NO_ROOM_MESSAGE);
  }
}

// req: unit.add-place, troop.add, player.add-field
/**
 * What the "Add unit" dialog offers and what its "Add" does: keeps the chosen player, leaves
 * terrain mode, then adds the unit or the troops.
 */
function addUnitActions(
  stores: Pick<WorkspaceProps, "store" | "camera" | "selection"> & { lastPlayer: LastPlayerStore },
  leaveTerrainMode: () => void,
) {
  const { lastPlayer } = stores;
  return {
    playerChoice: () => playerChoice(stores.store.getState(), lastPlayer.getSeat()),
    onAddUnit: (unit: UnitSpec) => {
      lastPlayer.setSeat(unit.player);
      leaveTerrainMode();
      addUnitOrWarn(stores, unit);
    },
    onAddTroops: (adds: TroopOrCamp) => {
      lastPlayer.setSeat(adds.player);
      leaveTerrainMode();
      addTroopsOrWarn(stores, adds);
    },
  };
}

// req: file.unsaved, pack.new-dialog
/** The "Discard unsaved changes?" and "New game" dialogs the "Game" menu opens. */
function GameDialogs({ gameMenu, store }: { gameMenu: GameMenuWiring; store: AppStore }) {
  return (
    <>
      <DiscardDialog
        open={gameMenu.pending !== null}
        onDiscard={gameMenu.onDiscard}
        onCancel={gameMenu.onCancel}
      />
      <NewGameDialog
        open={gameMenu.newGameOpen}
        onOpenChange={gameMenu.setNewGameOpen}
        getState={store.getState}
        onCreate={gameMenu.onCreate}
      />
    </>
  );
}

function useWorkspaceStores() {
  const [stores] = useState(() => ({
    lastPlayer: createLastPlayerStore(),
    addUnit: createAddUnitStore(),
    terrainCard: createTerrainCardStore(),
    battleWizard: createBattleWizardStore(),
  }));
  return stores;
}

// req: shell.toolbar, dice.panel, terrain-mode.switch, token.panel, battle.card, battle.add
/** The toolbar; below it the 3D view, the "Deployment" card, the side panels, and its messages. */
function Workspace(props: WorkspaceProps) {
  const { store, camera, selection, units, snap, measure, terrain, drag, dice, tokens } = props;
  const { lastPlayer, addUnit, terrainCard, battleWizard } = useWorkspaceStores();
  const panels = usePanelToggles(props);
  const tool = useMeasureTool(measure);
  const canGroup = useCanGroup({ store, selection }, tool !== null);
  const unitMenus = useUnitMenus({ store, selection }, tool !== null);
  const history = useHistory(store);
  const gameMenu = useGameMenu(
    { store, camera, selection, measure, terrain, dice, lastPlayer, terrainCard },
    props,
    battleWizard,
  );
  const terrainMode = useTerrainSwitch({ store, camera, terrain, selection, measure });
  const edit = useEditMenu(props, terrainMode.on, tool !== null);
  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <Toolbar
        game={gameMenu.game}
        store={store}
        {...edit}
        onResetView={camera.requestReset}
        defaultUnitName={() => defaultUnitName(store.getState())}
        {...addUnitActions({ store, camera, selection, lastPlayer }, terrainMode.leave)}
        addUnit={addUnit}
        canGroup={canGroup}
        selectedStands={() => selectedStands({ store, selection })}
        onGroup={(group) => groupOrWarn({ store, selection }, group)}
        {...unitMenus}
        tool={tool}
        onToggleTool={(next) => measure.dispatch({ type: "toggle", tool: next })}
        terrainMode={terrainMode}
        {...panels}
        snap={snap}
        showDeployment={props.showDeployment}
        units={units}
        terrainCard={terrainCard}
        random={props.random}
        terrainModes={{ terrain, selection, measure }}
        battleWizard={battleWizard}
        // req: history.controls
        history={tool === null ? history : NO_HISTORY_CONTROLS}
        onUndo={store.undo}
        onRedo={store.redo}
      />
      <div className="relative min-h-0 flex-1">
        <ViewLandmark dice={dice}>
          <TableView
            store={store}
            camera={camera}
            selection={selection}
            measure={measure}
            terrain={terrain}
            drag={drag}
            dice={dice}
            tokens={tokens}
            armies={props.armies}
            units={units}
            snap={snap}
            showDeployment={props.showDeployment}
            terrainCard={terrainCard}
            platform={props.platform}
            prefersReducedMotion={props.prefersReducedMotion}
            onSave={gameMenu.onSave}
            onLoad={gameMenu.onLoad}
            // req: select.all-keys
            onSelectAll={edit.select.onSelectAll}
            {...clipboardKeys(props, edit.clipboard)}
          />
        </ViewLandmark>
        <DeploymentCard store={store} addUnit={addUnit} armies={props.armies} />
        <SidePanels {...props} panels={panels} />
      </div>
      <GameDialogs gameMenu={gameMenu} store={store} />
      <Toaster />
    </div>
  );
}

// req: autosave.write, autosave.restore
function useAutosave(store: AppStore, { autosave, restoreMessage }: AppProps): void {
  useEffect(() => {
    if (autosave === undefined) {
      return;
    }
    return attachAutosave(store, autosave, (message) => toast(message));
  }, [store, autosave]);
  useEffect(() => {
    if (restoreMessage !== undefined) {
      // A fixed id keeps StrictMode's second effect run from showing it twice.
      toast(restoreMessage, { id: restoreMessage });
    }
  }, [restoreMessage]);
}

// req: clip.storage
/** The clipboard kept in `storage`, following other tabs' copies; one living as long as the page without it. */
function useClipboard(storage: ClipboardStorage | undefined): ClipboardStore {
  const [clipboard] = useState(() => createClipboardStore(storage ?? memoryStorage()));
  useEffect(() => clipboard.follow(window), [clipboard]);
  return clipboard;
}

// req: token.panel-narrow, army.panel
/** The Dice, Tokens and Armies panels' view states, kept to the width rule and to the game shown. */
function useSidePanels(store: AppStore): SidePanelStores {
  const [panels] = useState(() => ({
    dice: createDiceStore(),
    tokens: createTokensStore(),
    armies: createArmiesStore(),
  }));
  useEffect(() => attachPanelWidthRule(panels, window).dispose, [panels]);
  useEffect(() => followArmies(panels.armies, store), [panels, store]);
  return panels;
}

// req: table.webgl-missing, mat.render, terrain.models
/** The page, inside the theme: the workspace, or the WebGL 2 message where it can't run. */
export function App(props: AppProps) {
  const [store] = useState(() => props.store ?? createAppStore(createNewGame()));
  const [camera] = useState(() => props.camera ?? createCameraStore());
  const [selection] = useState(() => props.selection ?? createSelectionStore());
  const [units] = useState(() => props.units ?? createUnitsStore(store));
  const [snap] = useState(() => props.snap ?? createSnapStore());
  const [showDeployment] = useState(() => props.showDeployment ?? createShowDeploymentStore());
  const [measure] = useState(() => props.measure ?? createMeasureStore(store.getState));
  const [terrain] = useState(() => createTerrainStore());
  const [drag] = useState(createDragStore);
  const { dice, tokens, armies } = useSidePanels(store);
  const clipboard = useClipboard(props.clipboard);
  const [random] = useState(() => props.random ?? cryptoRandom());
  const [matTextures] = useState(() => props.matTextures ?? createMatTextures());
  const [troopTextures] = useState(() => props.troopTextures ?? createTroopTextures());
  const [terrainModels] = useState(() =>
    createModelCache(props.terrainModels ?? createTerrainModelLoader()),
  );
  const [platform] = useState(() => props.platform ?? browserPlatform());
  const [webgl] = useState(supportsWebgl2);
  useEffect(() => followGame(selection, store), [selection, store]);
  // req: measure.lifetime
  useEffect(() => store.subscribe(() => measure.dispatch({ type: "prune" })), [store, measure]);
  useEffect(() => followTerrain(terrain, store), [terrain, store]);
  // req: terrain-mode.switch
  useEffect(
    () =>
      measure.subscribe(() => {
        if (measure.getState().tool !== null) {
          switchTerrainMode({ terrain, selection, measure }, false);
        }
      }),
    [measure, terrain, selection],
  );
  useAutosave(store, props);
  useEffect(
    () => installTestBridge({ store, camera, selection, measure, terrain, drag, dice, clipboard }),
    [store, camera, selection, measure, terrain, drag, dice, clipboard],
  );
  return (
    <ThemeProvider>
      <MatTexturesProvider matTextures={matTextures}>
        <TroopTexturesProvider troopTextures={troopTextures}>
          <TerrainModelsProvider terrainModels={terrainModels}>
            <title>Wargaming Simulator</title>
            {webgl ? (
              <Workspace
                store={store}
                camera={camera}
                selection={selection}
                units={units}
                snap={snap}
                showDeployment={showDeployment}
                measure={measure}
                terrain={terrain}
                drag={drag}
                dice={dice}
                tokens={tokens}
                armies={armies}
                clipboard={clipboard}
                platform={platform}
                files={props.files ?? BROWSER_FILES}
                prefersReducedMotion={props.prefersReducedMotion}
                random={random}
              />
            ) : (
              <WebglMissing />
            )}
          </TerrainModelsProvider>
        </TroopTexturesProvider>
      </MatTexturesProvider>
    </ThemeProvider>
  );
}
