import type { Base } from "@wargaming/core/model/base.ts";

export type CustomShape = Base["shape"];

/** The dialog's size fields as typed, in whole mm. */
export type CustomSizes = { width: string; depth: string; diameter: string };

export const SIZE_ERROR_MESSAGE = "Enter a whole number from 1 to 300.";

const MIN_SIZE_MM = 1;
const MAX_SIZE_MM = 300;

// req: add.custom
/** Whether a size field holds a whole number of mm from 1 to 300. */
export function isValidSize(text: string): boolean {
  if (!/^[0-9]+$/.test(text)) {
    return false;
  }
  const mm = Number(text);
  return mm >= MIN_SIZE_MM && mm <= MAX_SIZE_MM;
}

// req: add.custom
/** The size fields a shape asks for, in dialog order. */
export function sizeFields(shape: CustomShape): readonly (keyof CustomSizes)[] {
  return shape === "round" ? ["diameter"] : ["width", "depth"];
}

// req: add.custom
/** The base the dialog describes, or null while any of the shape's fields is invalid. */
export function customBase(shape: CustomShape, sizes: CustomSizes): Base | null {
  if (!sizeFields(shape).every((field) => isValidSize(sizes[field]))) {
    return null;
  }
  switch (shape) {
    case "rect":
    case "oval":
      return { shape, width: Number(sizes.width), depth: Number(sizes.depth) };
    case "round":
      return { shape, diameter: Number(sizes.diameter) };
  }
}
