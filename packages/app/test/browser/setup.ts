import { vi } from "vitest";
import { loadFakeTexture } from "./mat-texture-helpers.ts";

// Every App without its own `matTextures` loads fake textures, so no test waits on the network.
vi.mock(import("#/renderer/mat-textures.ts"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createMatTextures: (load = loadFakeTexture) => actual.createMatTextures(load),
  };
});

// Likewise for the troop art of an App without its own `troopTextures`.
vi.mock(import("#/renderer/triumph/troop-textures.ts"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    createTroopTextures: (load = loadFakeTexture) => actual.createTroopTextures(load),
  };
});
