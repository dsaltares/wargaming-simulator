import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { type Block, type BlockMaterial, MODEL_BUILDERS } from "#/logic/terrain-builders.ts";
import {
  MODEL_RECIPES,
  MODELS_FOLDER,
  type ModelPart,
  SCATTER_ITEM_FILES,
  type ScatterModelItem,
} from "#/logic/terrain-catalog.ts";
import { TERRAIN_BLOCK_COLOURS } from "#/renderer/colours.ts";
import { facingToRotationY } from "#/renderer/three-mapping.ts";
import type { LoadModel } from "./model-cache.ts";

/** Loads one model file, named relative to the models folder. */
export type LoadFile = (file: string) => Promise<Object3D>;

const loadFromPage: LoadFile = async (file) => {
  const gltf = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}${MODELS_FOLDER}${file}`,
  );
  return gltf.scene;
};

/** Each file fetched once, however many parts and kinds use it. */
function onceEach(load: LoadFile): LoadFile {
  const files = new Map<string, Promise<Object3D>>();
  return (file) => {
    const known = files.get(file);
    if (known !== undefined) {
      return known;
    }
    const loading = load(file);
    files.set(file, loading);
    return loading;
  };
}

// Some kits place a file's model away from its origin, so a turn would swing it away.
/** The model in a group that puts its plan centre on the origin. */
function centredInPlan(model: Object3D): Object3D {
  const centred = new Group();
  centred.add(model);
  const centre = new Box3().setFromObject(centred, true).getCenter(new Vector3());
  model.position.x -= centre.x;
  model.position.z -= centre.z;
  return centred;
}

function placed(model: Object3D, { offset, lift = 0, turn, scale }: ModelPart): Object3D {
  const copy = model.clone();
  const holder = new Group();
  holder.add(copy);
  holder.position.set(offset.x, lift, -offset.y);
  holder.rotation.y = facingToRotationY(turn);
  holder.scale.setScalar(scale);
  return holder;
}

async function assemble(parts: readonly ModelPart[], load: LoadFile): Promise<Object3D> {
  const models = await Promise.all(parts.map((part) => load(part.file)));
  const group = new Group();
  parts.forEach((part, i) => {
    const model = models[i];
    if (model !== undefined) {
      group.add(placed(model, part));
    }
  });
  return group;
}

function blockMesh({ centre, lift, size }: Block, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new BoxGeometry(size.width, size.height, size.depth), material);
  mesh.position.set(centre.x, lift + size.height / 2, -centre.y);
  return mesh;
}

// req: terrain.looks
/** A built model: its files placed as parts, and its boxes in their materials' colours. */
async function build(builder: keyof typeof MODEL_BUILDERS, load: LoadFile): Promise<Object3D> {
  const { parts, blocks } = MODEL_BUILDERS[builder]();
  const group = await assemble(parts, load);
  const materials = new Map<BlockMaterial, MeshStandardMaterial>();
  const materialOf = (name: BlockMaterial) => {
    const known =
      materials.get(name) ??
      new MeshStandardMaterial({ color: TERRAIN_BLOCK_COLOURS[name], roughness: 0.8 });
    materials.set(name, known);
    return known;
  };
  for (const box of blocks) {
    group.add(blockMesh(box, materialOf(box.material)));
  }
  return group;
}

function isScatterItem(key: string): key is ScatterModelItem {
  return Object.hasOwn(SCATTER_ITEM_FILES, key);
}

// req: terrain.models
/**
 * Loads a model kind by assembling its recipe's parts or running its builder, or a scattered
 * item by its key.
 */
export function createTerrainModelLoader(loadFile: LoadFile = loadFromPage): LoadModel {
  const load = onceEach(async (file) => centredInPlan(await loadFile(file)));
  return (key) => {
    if (isScatterItem(key)) {
      return load(SCATTER_ITEM_FILES[key]);
    }
    const recipe = MODEL_RECIPES[key as keyof typeof MODEL_RECIPES];
    if (recipe === undefined) {
      return Promise.reject(new Error(`No model for ${key}`));
    }
    return "parts" in recipe ? assemble(recipe.parts, load) : build(recipe.builder, load);
  };
}
