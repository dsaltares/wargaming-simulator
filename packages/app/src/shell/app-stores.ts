import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { useEffect } from "react";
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
import type { OnlineTable } from "./online-table.ts";
import { attachPanelWidthRule } from "./panel-width-rule.ts";
import { cryptoRandom } from "./random.ts";
import { installTestBridge } from "./test-bridge.ts";
import type { ViewProps } from "./view-props.ts";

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
  onHome: () => void;
  online?: OnlineTable;
} & Pick<ViewProps, "enableAdvancedLighting" | "shadowMapSize" | "bouncedLight">;

export function createAppStores(props: AppProps): AppStores {
  const { random = cryptoRandom() } = props;
  const { store = createAppStore(createNewGame(), random) } = props;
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
    prefersReducedMotion,
    enableAdvancedLighting,
    shadowMapSize,
    bouncedLight,
    onHome = () => undefined,
    online,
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
    bouncedLight,
    onHome,
    online,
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

export type AppProps = ViewProps & {
  /** The page's troop art cache; one loading from `public/triumph/` when omitted. Tests pass fakes. */
  troopTextures?: TroopTextures;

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
  /** What "Home" in the "Game" menu does; nothing when omitted, as in browser tests. */
  onHome?: () => void;
  /** Set at a shared table, whose store is then a `SharedStore`; a solo table when omitted. */
  online?: OnlineTable;
};
