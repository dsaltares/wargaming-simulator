import { createNewGame } from "@wargaming/core/new-game.ts";
import { useEffect } from "react";
import type { RandomSource } from "#/logic/dice-draw.ts";
import { switchTerrainMode } from "#/logic/terrain-mode.ts";
import { type AddUnitStore, createAddUnitStore } from "#/renderer/add-unit-store.ts";
import { type CameraStore, createCameraStore } from "#/renderer/camera-store.ts";
import {
  type ClipboardStorage,
  type ClipboardStore,
  createClipboardStore,
  memoryStorage,
} from "#/renderer/clipboard-store.ts";
import { createDiceStore, type DiceStore } from "#/renderer/dice-store.ts";
import { createDragStore, type DragStore } from "#/renderer/drag-store.ts";
import { browserPlatform } from "#/renderer/game-keys-edge.ts";
import { createLastPlayerStore, type LastPlayerStore } from "#/renderer/last-player-store.ts";
import type { MatTextures } from "#/renderer/mat-textures.ts";
import { createMeasureStore, type MeasureStore } from "#/renderer/measure-store.ts";
import {
  createSelectionStore,
  followGame,
  type SelectionStore,
} from "#/renderer/selection-store.ts";
import {
  createShowDeploymentStore,
  type ShowDeploymentStore,
} from "#/renderer/show-deployment-store.ts";
import { createSnapStore, type SnapStore } from "#/renderer/snap-store.ts";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";
import {
  createTerrainStore,
  followGame as followTerrain,
  type TerrainStore,
} from "#/renderer/terrain-store.ts";
import { createTokensStore, type TokensStore } from "#/renderer/tokens-store.ts";
import {
  type ArmiesStore,
  createArmiesStore,
  followGame as followArmies,
} from "#/renderer/triumph/armies-store.ts";
import {
  type BattleWizardStore,
  createBattleWizardStore,
} from "#/renderer/triumph/battle-wizard-store.ts";
import {
  createTerrainCardStore,
  type TerrainCardStore,
} from "#/renderer/triumph/terrain-card-store.ts";
import type { TroopTextures } from "#/renderer/triumph/troop-textures.ts";
import { createUnitsStore, type UnitsStore } from "#/renderer/units-store.ts";
import { type AppStore, createAppStore } from "./app-store.ts";
import type { AutosaveStorage } from "./autosave.ts";
import { BROWSER_FILES, type GameFiles } from "./file-io.ts";
import { attachPanelWidthRule } from "./panel-width-rule.ts";
import { cryptoRandom } from "./random.ts";
import { installTestBridge } from "./test-bridge.ts";

/** Everything the page's parts read and change; made once, so it never changes identity. */
export type AppStores = {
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
  lastPlayer: LastPlayerStore;
  addUnit: AddUnitStore;
  terrainCard: TerrainCardStore;
  battleWizard: BattleWizardStore;
  platform: string;
  files: GameFiles;
  random: RandomSource;
  prefersReducedMotion?: () => boolean;
  enableAdvancedLighting?: boolean;
  shadowMapSize?: number;
  onHome: () => void;
};

export function createAppStores(props: AppProps): AppStores {
  const { store = createAppStore(createNewGame()) } = props;
  const {
    camera = createCameraStore(),
    selection = createSelectionStore(),
    units = createUnitsStore(store),
    snap = createSnapStore(),
    showDeployment = createShowDeploymentStore(),
    measure = createMeasureStore(store.getState),
    // req: clip.storage
    clipboard = memoryStorage(),
    platform = browserPlatform(),
    files = BROWSER_FILES,
    random = cryptoRandom(),
    prefersReducedMotion,
    enableAdvancedLighting,
    shadowMapSize,
    onHome = () => undefined,
  } = props;
  return {
    store,
    camera,
    selection,
    units,
    snap,
    showDeployment,
    measure,
    terrain: createTerrainStore(),
    drag: createDragStore(),
    dice: createDiceStore(),
    tokens: createTokensStore(),
    armies: createArmiesStore(),
    clipboard: createClipboardStore(clipboard),
    lastPlayer: createLastPlayerStore(),
    addUnit: createAddUnitStore(),
    terrainCard: createTerrainCardStore(),
    battleWizard: createBattleWizardStore(),
    platform,
    files,
    random,
    prefersReducedMotion,
    enableAdvancedLighting,
    shadowMapSize,
    onHome,
  };
}

/** Keeps the stores in step with the game and with each other while the page is mounted. */
export function useStoreLinks(stores: AppStores): void {
  const { store, camera, selection, measure, terrain, drag, dice, tokens, armies, clipboard } =
    stores;
  useEffect(() => followGame(selection, store), [selection, store]);
  // req: measure.lifetime
  useEffect(() => store.subscribe(() => measure.dispatch({ type: "prune" })), [store, measure]);
  useEffect(() => followTerrain(terrain, store), [terrain, store]);
  // req: terrain-mode.switch
  useEffect(
    () =>
      measure.subscribe(() => {
        if (measure.getState().tool !== null) {
          switchTerrainMode({ terrain, selection, measure }, { on: false });
        }
      }),
    [measure, terrain, selection],
  );
  // req: clip.storage
  useEffect(() => clipboard.follow(window), [clipboard]);
  // req: token.panel-narrow, army.panel
  useEffect(
    () => attachPanelWidthRule({ dice, tokens, armies }, window).dispose,
    [dice, tokens, armies],
  );
  useEffect(() => followArmies(armies, store), [armies, store]);
  useEffect(
    () => installTestBridge({ store, camera, selection, measure, terrain, drag, dice, clipboard }),
    [store, camera, selection, measure, terrain, drag, dice, clipboard],
  );
}

export type AppProps = {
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
  /**
   * Bakes each mat's sky as backdrop and soft light; flat colours when omitted, as in browser
   * tests, where every test's new WebGL context would bake again.
   */
  enableAdvancedLighting?: boolean;
  /**
   * The width of the sun's square shadow map in texels; no shadows when omitted, as in browser
   * tests, where every test's new WebGL context would compile the shadow shaders again.
   */
  shadowMapSize?: number;
  /** What "Home" in the "Game" menu does; nothing when omitted, as in browser tests. */
  onHome?: () => void;
};
