import { DICE, type DieKind, type Face } from "@wargaming/core/model/dice.ts";
import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from "three";
import type { Vec3 } from "#/logic/camera.ts";
import { DIE_FACES } from "#/logic/dice-faces.ts";
import { dot } from "#/logic/quaternion.ts";
import type { Theme } from "#/logic/theme.ts";
import { DIE_COLOURS } from "./colours.ts";

const TEXTURE_SIZE = 128;
const PIP_RADIUS = 0.09;
// req: dice.tray-failed
export const FAILED_OPACITY = 0.4;

type Side = { normal: Vec3; right: Vec3; up: Vec3 };

// Three's box sides in material order (+x, −x, +y, −y, +z, −z), in core axes: each side's
// normal and the directions its texture's right and top run along.
const BOX_SIDES: readonly Side[] = [
  { normal: { x: 1, y: 0, z: 0 }, right: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: -1, y: 0, z: 0 }, right: { x: 0, y: -1, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: 0, y: 0, z: 1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 } },
  { normal: { x: 0, y: 0, z: -1 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: -1, z: 0 } },
  { normal: { x: 0, y: -1, z: 0 }, right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } },
  { normal: { x: 0, y: 1, z: 0 }, right: { x: -1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } },
];

type SideFace = { face: Face; turn: number };

// req: dice.tray
/** The face on a box side, and the turn (clockwise on the canvas) that puts its top at `up`. */
function sideFace(side: Side): SideFace {
  const index = DIE_FACES.findIndex((candidate) => dot(candidate.normal, side.normal) > 0.5);
  const slot = DIE_FACES[index];
  if (slot === undefined) {
    throw new Error("A box side has no die face");
  }
  return {
    face: (index + 1) as Face,
    turn: Math.atan2(dot(slot.up, side.right), dot(slot.up, side.up)),
  };
}

// Pip centres on a unit face, top left first, for faces 1 to 6.
const PIPS: readonly (readonly [number, number][])[] = [
  [[0.5, 0.5]],
  [
    [0.25, 0.25],
    [0.75, 0.75],
  ],
  [
    [0.25, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
  ],
  [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.5],
    [0.75, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
];

function drawPips(context: CanvasRenderingContext2D, face: Face) {
  for (const [x, y] of PIPS[face - 1] ?? []) {
    context.beginPath();
    context.arc(x * TEXTURE_SIZE, y * TEXTURE_SIZE, PIP_RADIUS * TEXTURE_SIZE, 0, 2 * Math.PI);
    context.fill();
  }
}

function drawText(context: CanvasRenderingContext2D, text: string, y: number, size: number) {
  context.font = `bold ${size * TEXTURE_SIZE}px sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, TEXTURE_SIZE / 2, y * TEXTURE_SIZE);
}

/** An arrow pointing to the top of the face, centred at `y`, `length` of the face long. */
function drawArrow(context: CanvasRenderingContext2D, y: number, length: number) {
  const s = TEXTURE_SIZE;
  const half = (length * s) / 2;
  const cy = y * s;
  context.beginPath();
  context.moveTo(s / 2, cy - half);
  context.lineTo(s / 2 + half * 0.6, cy - half * 0.2);
  context.lineTo(s / 2 + half * 0.2, cy - half * 0.2);
  context.lineTo(s / 2 + half * 0.2, cy + half);
  context.lineTo(s / 2 - half * 0.2, cy + half);
  context.lineTo(s / 2 - half * 0.2, cy - half * 0.2);
  context.lineTo(s / 2 - half * 0.6, cy - half * 0.2);
  context.closePath();
  context.fill();
}

// req: dice.tray
/** One face's art: D6 pips, numerals or "Misfire", and Scatter arrows or "Hit!". */
function drawFace(context: CanvasRenderingContext2D, kind: DieKind, face: Face) {
  const label = DICE[kind].labels[face - 1] ?? "";
  if (kind === "d6") {
    drawPips(context, face);
  } else if (kind === "scatter" && label === "Hit!") {
    drawText(context, label, 0.6, 0.3);
    drawArrow(context, 0.25, 0.3);
  } else if (kind === "scatter") {
    drawArrow(context, 0.5, 0.8);
  } else {
    drawText(context, label, 0.5, label.length > 2 ? 0.22 : 0.55);
  }
}

function faceTexture(kind: DieKind, { face, turn }: SideFace, theme: Theme): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  const colours = DIE_COLOURS[theme];
  if (context !== null) {
    context.fillStyle = colours.face;
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.translate(TEXTURE_SIZE / 2, TEXTURE_SIZE / 2);
    context.rotate(turn);
    context.translate(-TEXTURE_SIZE / 2, -TEXTURE_SIZE / 2);
    context.fillStyle = colours.ink;
    drawFace(context, kind, face);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const textures = new Map<string, CanvasTexture[]>();
const materials = new Map<string, MeshStandardMaterial[]>();

/** A kind's six face textures in the theme, in box side order: drawn once, then shared. */
function kindTextures(kind: DieKind, theme: Theme): CanvasTexture[] {
  const key = `${kind}:${theme}`;
  let set = textures.get(key);
  if (set === undefined) {
    set = BOX_SIDES.map((side) => faceTexture(kind, sideFace(side), theme));
    textures.set(key, set);
  }
  return set;
}

// req: dice.tray, dice.tray-failed
/** The shared materials of a die of `kind`, one per box side; `failed` ones are see-through. */
export function dieMaterials(
  kind: DieKind,
  theme: Theme,
  { failed }: { failed: boolean },
): MeshStandardMaterial[] {
  const key = `${kind}:${theme}:${failed}`;
  let set = materials.get(key);
  if (set === undefined) {
    set = kindTextures(kind, theme).map(
      (map) =>
        new MeshStandardMaterial({
          map,
          transparent: failed,
          opacity: failed ? FAILED_OPACITY : 1,
        }),
    );
    materials.set(key, set);
  }
  return set;
}
