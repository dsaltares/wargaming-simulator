import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  Box3,
  type Camera,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Raycaster,
  type Texture,
  Vector3,
} from "three";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import type { LoadTexture } from "#/renderer/texture-cache.ts";
import { createTroopTextures } from "#/renderer/triumph/troop-textures.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { recordingLoader } from "#test/browser/mat-texture-helpers.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { canvasElement, frames, mountedCamera, pixelOf } from "#test/browser/view-helpers.ts";

const KNIGHTS: Stand = {
  id: "KnightsStand_0000000a",
  base: { shape: "rect", width: 40, depth: 30 },
  position: { x: 100, y: 0 },
  facing: 900,
  troop: { type: "knights" },
};

const CAMP: Stand = {
  id: "CampStand_0000000000b",
  base: { shape: "rect", width: 120, depth: 40 },
  position: { x: 100, y: 0 },
  facing: 900,
  camp: "camp",
};

const SKIRMISH = { type: "skirmish", chain: 25, spread: 229 } as const;

/** A new Triumph! game whose only stand is `stand`. */
function triumphGame(stand?: Stand): GameState {
  const game = createNewGame();
  const [unit] = game.units;
  if (stand === undefined || unit === undefined) {
    return { ...game, game: "triumph", stands: [], units: [] };
  }
  return { ...game, game: "triumph", stands: [stand], units: [{ ...unit, standIds: [stand.id] }] };
}

function object(name: string): Object3D | undefined {
  return getScene()?.getObjectByName(name);
}

function artMesh(id: string): Mesh | undefined {
  return object(`stand-art:${id}`)?.children[0] as Mesh | undefined;
}

const artName = (id: string) =>
  (artMesh(id)?.material as MeshStandardMaterial | undefined)?.map?.name;

const round = (value: number) => Math.round(value * 10) / 10 + 0;

/** The art's extent on the table, in core x and y, and its height, to 0.1 mm. */
function artSpan(id: string) {
  const mesh = artMesh(id);
  if (mesh === undefined) {
    return null;
  }
  // The art can be there before the first frame places its group.
  mesh.updateWorldMatrix(true, false);
  const box = new Box3().setFromObject(mesh);
  return {
    x: [round(box.min.x), round(box.max.x)],
    y: [round(-box.max.z), round(-box.min.z)],
    height: [round(box.min.y), round(box.max.y)],
  };
}

/** Where the middle of the image's top edge is drawn, in core x and y. */
function artTopEdge(id: string) {
  const at = artMesh(id)?.localToWorld(new Vector3(0, 0.5, 0));
  return at === undefined ? null : { x: round(at.x), y: round(-at.z) };
}

const toastCount = () => document.querySelectorAll("[data-sonner-toast]").length;

describe("troop and camp art on stands", () => {
  let store: AppStore;
  let view: Camera;

  async function show(game: GameState, load?: LoadTexture) {
    await resetTheme();
    store = createAppStore(game);
    const troopTextures = load === undefined ? undefined : createTroopTextures(load);
    await render(<App store={store} troopTextures={troopTextures} />);
    view = await mountedCamera();
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[troop.art#place] a turned stand's art spans its base, top edge at its front", async () => {
    await show(triumphGame(KNIGHTS));

    await expect.poll(() => artName(KNIGHTS.id)).toBe("troop:knights");
    expect(artSpan(KNIGHTS.id)).toEqual({ x: [85, 115], y: [-20, 20], height: [3, 3] });
    expect(artTopEdge(KNIGHTS.id)).toEqual({ x: 115, y: 0 });
    const front = object(`stand-front:${KNIGHTS.id}`)?.getWorldPosition(new Vector3());
    expect(front?.x).toBeGreaterThan(110);
  });

  it("[troop.art#general] the general's art follows stand.set-general", async () => {
    await show(triumphGame(KNIGHTS));
    await expect.poll(() => artName(KNIGHTS.id)).toBe("troop:knights");

    const result = store.dispatch({
      type: "stand.set-general",
      args: { standId: KNIGHTS.id, general: true },
    });

    expect(result.ok).toBe(true);
    await expect.poll(() => artName(KNIGHTS.id)).toBe("troop:knights:general");
  });

  it("[troop.art#none] a stand without a troop has no art", async () => {
    const game = createNewGame();
    await show(game);
    const id = game.stands[0]?.id ?? "";
    await expect.poll(() => object(`stand:${id}`)).toBeTruthy();

    await frames(2);
    expect(object(`stand-art:${id}`)).toBeUndefined();
  });

  it("[troop.art-fallback#failed] a stand whose art fails is drawn without it, once", async () => {
    const loader = recordingLoader(["spear.webp"]);
    await show(triumphGame(), loader.load);
    const spear: Stand = { ...KNIGHTS, facing: 0, troop: { type: "spear" } };
    const unit = {
      id: "SpearUnit_00000000000",
      name: "Spear",
      formation: SKIRMISH,
      standIds: [spear.id],
    };

    const result = store.dispatch({ type: "unit.add", args: { unit, stands: [spear] } });

    expect(result.ok).toBe(true);
    await expect.poll(() => object(`stand-front:${spear.id}`)).toBeTruthy();
    expect(object(`stand:${spear.id}`)).toBeTruthy();
    store.dispatch({ type: "stand.move", args: { standId: spear.id, to: { x: 120, y: 0 } } });
    await frames(3);
    expect(object(`stand-art:${spear.id}`)).toBeUndefined();
    expect(toastCount()).toBe(0);
    expect(loader.urls).toEqual(["/triumph/spear.webp"]);
  });

  it("[camp.art#place] a turned camp's art is the largest square, centred, top at its front", async () => {
    await show(triumphGame(CAMP));

    await expect.poll(() => artName(CAMP.id)).toBe("camp:camp");
    expect(artSpan(CAMP.id)).toEqual({ x: [80, 120], y: [-20, 20], height: [3, 3] });
    expect(artTopEdge(CAMP.id)).toEqual({ x: 120, y: 0 });
    const front = object(`stand-front:${CAMP.id}`)?.getWorldPosition(new Vector3());
    expect(front?.x).toBeGreaterThan(110);
  });

  it("[camp.art#failed] a camp whose art fails is drawn without it, once", async () => {
    const loader = recordingLoader(["camps/camp.webp"]);
    await show(triumphGame(), loader.load);
    const unit = {
      id: "CampUnit_000000000000",
      name: "Camp",
      formation: SKIRMISH,
      standIds: [CAMP.id],
    };

    const result = store.dispatch({ type: "unit.add", args: { unit, stands: [CAMP] } });

    expect(result.ok).toBe(true);
    await expect.poll(() => object(`stand-front:${CAMP.id}`)).toBeTruthy();
    expect(object(`stand:${CAMP.id}`)).toBeTruthy();
    store.dispatch({ type: "stand.move", args: { standId: CAMP.id, to: { x: 120, y: 0 } } });
    await frames(3);
    expect(object(`stand-art:${CAMP.id}`)).toBeUndefined();
    expect(toastCount()).toBe(0);
    expect(loader.urls).toEqual(["/triumph/camps/camp.webp"]);
  });

  it("[camp.art] a camp's art never takes a pointer hit, and moves with the drag preview", async () => {
    await show(triumphGame(CAMP));
    await expect.poll(() => artName(CAMP.id)).toBe("camp:camp");
    const art = object(`stand-art:${CAMP.id}`);
    const down = new Raycaster(new Vector3(100, 100, 0), new Vector3(0, -1, 0));
    expect(art === undefined ? ["none"] : down.intersectObject(art)).toEqual([]);

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 100, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
    ]);

    await expect.poll(() => object(`stand:${CAMP.id}`)?.position.x ?? 0).toBeGreaterThan(250);
    const stand = object(`stand:${CAMP.id}`)?.getWorldPosition(new Vector3());
    const drawn = art?.getWorldPosition(new Vector3());
    expect(drawn?.x).toBeCloseTo(stand?.x ?? Number.NaN, 3);
    expect(drawn?.z).toBeCloseTo(stand?.z ?? Number.NaN, 3);
  });

  it("[troop.art-fallback] a stand whose art is still loading is drawn without it", async () => {
    await show(triumphGame(KNIGHTS), () => new Promise<Texture>(() => undefined));
    await expect.poll(() => object(`stand:${KNIGHTS.id}`)).toBeTruthy();

    await frames(2);
    expect(object(`stand-art:${KNIGHTS.id}`)).toBeUndefined();
  });

  it("[troop.art] the art never takes a pointer hit, and moves with the drag preview", async () => {
    await show(triumphGame(KNIGHTS));
    await expect.poll(() => artName(KNIGHTS.id)).toBe("troop:knights");
    const art = object(`stand-art:${KNIGHTS.id}`);
    const down = new Raycaster(new Vector3(100, 100, 0), new Vector3(0, -1, 0));
    expect(art === undefined ? ["none"] : down.intersectObject(art)).toEqual([]);

    const target = canvasElement();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: 100, y: 0 }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 300, y: 0 }) },
    ]);

    await expect.poll(() => object(`stand:${KNIGHTS.id}`)?.position.x ?? 0).toBeGreaterThan(250);
    const stand = object(`stand:${KNIGHTS.id}`)?.getWorldPosition(new Vector3());
    const drawn = art?.getWorldPosition(new Vector3());
    expect(drawn?.x).toBeCloseTo(stand?.x ?? Number.NaN, 3);
    expect(drawn?.z).toBeCloseTo(stand?.z ?? Number.NaN, 3);
    expect(store.getState().stands[0]?.position).toEqual({ x: 100, y: 0 });
  });

  it("[troop.art] the art turns with the stand's turn preview", async () => {
    await show(triumphGame({ ...KNIGHTS, facing: 0 }));
    await expect.poll(() => artName(KNIGHTS.id)).toBe("troop:knights");
    const target = canvasElement();
    await userEvent.pointer({
      target,
      coords: pixelOf(view, { x: 100, y: 0 }),
      keys: "[MouseLeft]",
    });
    await expect.poll(() => object("rotate-handle")?.visible).toBe(true);

    const handle = object("rotate-handle")?.getWorldPosition(new Vector3()) ?? new Vector3();
    await userEvent.pointer([
      { target, coords: pixelOf(view, { x: handle.x, y: -handle.z }), keys: "[MouseLeft>]" },
      { target, coords: pixelOf(view, { x: 40, y: 0 }) },
    ]);

    const turn = () =>
      object(`stand:${KNIGHTS.id}`)?.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion());
    await expect.poll(turn).toBeGreaterThan(0.5);
    const standTurn = object(`stand:${KNIGHTS.id}`)?.getWorldQuaternion(new Quaternion());
    const artTurn = object(`stand-art:${KNIGHTS.id}`)?.getWorldQuaternion(new Quaternion());
    expect(standTurn && artTurn ? standTurn.angleTo(artTurn) : Number.NaN).toBeLessThan(1e-6);
    expect(store.getState().stands[0]?.facing).toBe(0);
  });
});
