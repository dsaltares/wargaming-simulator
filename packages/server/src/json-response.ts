import { encodeJson } from "@wargaming/core/codec.ts";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";

/** Sends a JSON body checked against its schema. The only way the server answers with JSON. */
export function jsonResponse<S extends z.ZodType>(
  c: Context,
  schema: S,
  value: z.input<S>,
  status: ContentfulStatusCode,
): Response {
  return c.body(encodeJson(schema, value), status, { "content-type": "application/json" });
}
