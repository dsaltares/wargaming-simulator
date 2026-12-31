import { createRef, type RefObject } from "react";
import type { AppliedStore } from "./applied-store.ts";
import type { CameraStore } from "./camera-store.ts";
import type { DiceStore } from "./dice-store.ts";
import type { DragStore } from "./drag-store.ts";
import type { ShellShortcuts } from "./game-keys-edge.ts";
import type { HoverStore } from "./hover-store.ts";
import type { BouncedLightSettings } from "./lighting/bounce-edge.ts";
import type { MeasureStore } from "./measure-store.ts";
import type { SelectionStore } from "./selection-store.ts";
import type { ShowDeploymentStore } from "./show-deployment-store.ts";
import type { SnapStore } from "./snap-store.ts";
import type { TerrainStore } from "./terrain-store.ts";
import type { TokensStore } from "./tokens-store.ts";
import type { ArmiesStore } from "./triumph/armies-store.ts";
import type { TerrainCardStore } from "./triumph/terrain-card-store.ts";
import type { UnitsStore } from "./units-store.ts";

const OVERLAYS = ["measure", "unit", "loose", "terrain", "move", "wheel", "selectionBox"] as const;

/** The DOM elements drawn over the canvas, which the frame edges move. */
type OverlayElements = Readonly<
  Record<(typeof OVERLAYS)[number], RefObject<HTMLDivElement | null>>
>;

export function createOverlayElements(): OverlayElements {
  return Object.fromEntries(
    OVERLAYS.map((name) => [name, createRef<HTMLDivElement>()]),
  ) as OverlayElements;
}

export type SceneProps = {
  store: AppliedStore;
  camera: CameraStore;
  selection: SelectionStore;
  measure: MeasureStore;
  terrain: TerrainStore;
  drag: DragStore;
  dice: DiceStore;
  tokens: TokensStore;
  armies: ArmiesStore;
  units: UnitsStore;
  snap: SnapStore;
  showDeployment: ShowDeploymentStore;
  terrainCard: TerrainCardStore;
  hover: HoverStore;
  elements: OverlayElements;
  keys: GameKeysContext;
  /** Whether the player prefers reduced motion: dice then land at once. */
  prefersReducedMotion: () => boolean;
  /** Bakes each mat's sky as backdrop and soft light; flat colours when off. */
  enableAdvancedLighting?: boolean;
  /** The width of the sun's square shadow map in texels; no shadows when omitted. */
  shadowMapSize?: number;
  /** Sizes the probe grids of bounced light; no bounced light when omitted. */
  bouncedLight?: BouncedLightSettings;
};

type GameKeysContext = {
  /** The platform name, as the browser reports it: it picks Ctrl or Cmd for the game keys. */
  platform: string;
  /** The shell's current save, load, select-all and clipboard actions. */
  actions: RefObject<ShellShortcuts>;
};
