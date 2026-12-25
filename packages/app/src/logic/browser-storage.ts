import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import type { z } from "zod";

/** A getter, because reading `localStorage` itself throws when site data is blocked. */
export type GetStorage<Part extends "getItem" | "setItem" = "getItem" | "setItem"> = () => Pick<
  Storage,
  Part
>;

/** The text stored under `key`; null when there is none or storage can't be read. */
export function readStored(getStorage: GetStorage<"getItem">, key: string): string | null {
  try {
    return getStorage().getItem(key);
  } catch {
    return null;
  }
}

/** Stores the text; false when storage is full or blocked. */
export function writeStored(getStorage: GetStorage<"setItem">, key: string, text: string): boolean {
  try {
    getStorage().setItem(key, text);
    return true;
  } catch {
    return false;
  }
}

/**
 * A player's choice kept as JSON under `key`; `fallback` when it is missing or unreadable. A
 * choice that can't be saved still applies for this visit.
 */
export function storedChoice<Choice>(
  key: string,
  schema: z.ZodType<Choice, Choice>,
  fallback: Choice,
) {
  const parse = (text: string | null): Choice => {
    const result = text === null ? null : decodeJson(schema, text);
    return result?.ok ? result.value : fallback;
  };
  return {
    parse,
    load: (getStorage: GetStorage<"getItem">) => parse(readStored(getStorage, key)),
    save(getStorage: GetStorage<"setItem">, choice: Choice): void {
      writeStored(getStorage, key, encodeJson(schema, choice));
    },
  };
}
