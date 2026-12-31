import type { BouncedLightSettings } from "#/renderer/lighting/bounce-edge.ts";
import type { MatTextures } from "#/renderer/mat-textures.ts";
import type { LoadModel } from "#/renderer/terrain/model-cache.ts";

/** What the 3D view loads and how it is lit: the page's own when omitted, tests pass their own. */
export type ViewProps = {
  /** The page's mat texture cache; one loading from `public/mats/` when omitted. Tests pass fakes. */
  matTextures?: MatTextures;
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
  /**
   * Works out light bounced off the table and the terrain, with probe grids sized by this; none
   * when omitted, as in browser tests, where a grid takes tens of seconds on the software renderer.
   */
  bouncedLight?: BouncedLightSettings;
};
