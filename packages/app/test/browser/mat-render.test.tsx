import { createNewGame } from "@wargaming/core/new-game.ts";
import type { Light, Mesh, MeshStandardMaterial, Texture } from "three";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { TABLE_EDGE_COLOUR } from "#/renderer/colours.ts";
import { createMatTextures, type MatTextures } from "#/renderer/mat-textures.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import type { GameFiles, PickedFile } from "#/shell/file-io.ts";
import { recordingLoader } from "./mat-texture-helpers.ts";
import { chooseTheme, htmlIsDark, resetTheme } from "./theme-helpers.tsx";
import { frames, mountedCamera } from "./view-helpers.ts";

const STAND = "V1StGXR8_Z5jdHi6B-myT";
const SNOW_GAME = `{"format":"wargaming-game","version":1,"initial":{"table":{"width":1829,"depth":1219,"mat":"snow"},"terrain":[],"stands":[{"id":"${STAND}","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["${STAND}"]}],"rolls":[]},"commands":[],"step":0}`;

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });

function tableMaterials(): MeshStandardMaterial[] {
  const table = getScene()?.getObjectByName("table") as Mesh | undefined;
  return (table?.material ?? []) as MeshStandardMaterial[];
}

function top(): MeshStandardMaterial | undefined {
  return tableMaterials()[2];
}

const topMapName = () => top()?.map?.name;

/** What the top face looks like: its colour, map, finish and the scene's lights. */
function topLook() {
  const material = top();
  const lights: Light[] = [];
  getScene()?.traverse((object) => {
    if ((object as Light).isLight) {
      lights.push(object as Light);
    }
  });
  return {
    colour: material?.color.getHexString(),
    map: material?.map,
    roughness: material?.roughness,
    metalness: material?.metalness,
    lights: lights.map((light) => [light.type, light.intensity, light.color.getHexString()]),
  };
}

const toastCount = () => document.querySelectorAll("[data-sonner-toast]").length;

describe("the table mat on the table top", () => {
  let store: AppStore;
  let picks: (PickedFile | null)[];

  async function show(matTextures: MatTextures) {
    await resetTheme();
    store = createAppStore(createNewGame());
    picks = [];
    const files: GameFiles = {
      download: () => undefined,
      pick: () => Promise.resolve(picks.shift() ?? null),
      now: () => new Date(2026, 11, 17, 9, 0),
    };
    await render(<App store={store} files={files} matTextures={matTextures} />);
    await mountedCamera();
  }

  async function chooseMat(name: string) {
    await userEvent.click(toolbarButton("Table"));
    await userEvent.click(page.getByRole("menuitemradio", { name, exact: true }));
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  }

  it("[mat.render] the top shows the mat's texture, repeated every 300 mm, matte; the sides are the edge colour", async () => {
    await show(createMatTextures(recordingLoader().load));

    await expect.poll(topMapName).toBe("mat:grass");

    const material = top();
    expect(material?.map?.repeat.x).toBeCloseTo(1829 / 300, 6);
    expect(material?.map?.repeat.y).toBeCloseTo(1219 / 300, 6);
    expect(material?.color.getHexString()).toBe("ffffff");
    expect([material?.roughness, material?.metalness]).toEqual([1, 0]);
    const sides = tableMaterials().filter((_, face) => face !== 2);
    expect(sides).toHaveLength(5);
    for (const side of sides) {
      expect(`#${side.color.getHexString()}`).toBe(TABLE_EDGE_COLOUR);
    }
  });

  it("[mat.render#loaded-game] a loaded game file whose mat is snow shows the snow texture", async () => {
    await show(createMatTextures(recordingLoader().load));
    await expect.poll(topMapName).toBe("mat:grass");
    picks.push({ name: "snow.json", text: SNOW_GAME });

    await userEvent.click(toolbarButton("Game"));
    await userEvent.click(page.getByRole("menuitem", { name: "Load game…" }));

    await expect.poll(() => store.getState().table.mat).toBe("snow");
    await expect.poll(topMapName).toBe("mat:snow");
  });

  it("[mat.render#theme] choosing Dark leaves the grass texture, its colour and the lighting as they were", async () => {
    await show(createMatTextures(recordingLoader().load));
    await expect.poll(topMapName).toBe("mat:grass");
    const before = topLook();

    await chooseTheme("dark");
    await expect.poll(htmlIsDark).toBe(true);
    await frames(2);

    expect(topLook()).toEqual(before);
    expect(topLook().map?.name).toBe("mat:grass");
  });

  it("[mat.fallback] while the texture loads, the top is the mat's base colour with no map", async () => {
    await show(createMatTextures(() => new Promise<Texture>(() => undefined)));

    await expect.poll(() => top()?.color.getHexString()).toBe("606d30");
    expect(top()?.map).toBeNull();
  });

  it("[mat.fallback#failed] a Desert texture that can't load leaves the top in #c2a177, with no message", async () => {
    const loader = recordingLoader(["/desert.jpg"]);
    await show(createMatTextures(loader.load));
    await expect.poll(topMapName).toBe("mat:grass");

    await chooseMat("Desert");

    await expect.poll(() => top()?.color.getHexString()).toBe("c2a177");
    expect(top()?.map).toBeNull();
    expect(store.getState().table.mat).toBe("desert");
    await frames(2);
    expect(toastCount()).toBe(0);
    await chooseMat("Snow");
    await expect.poll(topMapName).toBe("mat:snow");
    await chooseMat("Desert");
    await expect.poll(() => top()?.color.getHexString()).toBe("c2a177");
    expect(loader.urls.filter((url) => url.endsWith("/desert.jpg"))).toHaveLength(1);
  });
});
