import { z } from "zod";

// The only module that touches JSON (design §2, §8): saving, loading, network messages, API
// bodies and localStorage values all go through these two functions and a Zod schema.

// req: state.decode
export type DecodeErrorCode = "invalid-json" | "invalid-shape";
export type DecodeResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: { code: DecodeErrorCode; message: string; path: string } };

// req: state.canonical
/**
 * Encodes a value as canonical JSON text. `schema.parse` rebuilds every object in the schema's
 * key order, and `JSON.stringify` writes no whitespace, numbers in their shortest round-trip
 * form and -0 as 0. Throws if the value does not match the schema: that is a programming error.
 */
export function encodeJson<S extends z.ZodType>(schema: S, value: z.input<S>): string {
  return JSON.stringify(schema.parse(value));
}

// req: state.decode
/** Parses JSON text and checks it against the schema. Never throws. */
export function decodeJson<S extends z.ZodType>(
  schema: S,
  text: string,
): DecodeResult<z.output<S>> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return failure("invalid-json", String(error), "");
  }
  const result = schema.safeParse(data);
  if (result.success) {
    return { ok: true, value: result.data };
  }
  const path = result.error.issues.slice(0, 1).flatMap(offendingPath).map(String).join(".");
  return failure("invalid-shape", z.prettifyError(result.error), path);
}

function failure<T>(code: DecodeErrorCode, message: string, path: string): DecodeResult<T> {
  return { ok: false, error: { code, message, path } };
}

/**
 * The path of the field an issue is about ([] for the root). An unknown field is reported on its
 * parent object, so its own key is appended: the field itself is what offends.
 */
function offendingPath(issue: z.core.$ZodIssue): PropertyKey[] {
  return issue.code === "unrecognized_keys"
    ? [...issue.path, ...issue.keys.slice(0, 1)]
    : issue.path;
}
