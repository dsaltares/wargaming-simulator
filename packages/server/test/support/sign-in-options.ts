import { decodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";
import type { Browser } from "./browser.ts";

const AnswerSchema = z.object({ result: z.object({ data: z.object({ google: z.boolean() }) }) });

/** `account.signInOptions` through tRPC, as `/sign-in` asks for it. */
export async function signInOptionsOf(browser: Browser): Promise<{ google: boolean }> {
  const response = await browser.fetch("/api/trpc/account.signInOptions");
  const answer = decodeJson(AnswerSchema, await response.text());
  if (!answer.ok) {
    throw new Error(`Unexpected signInOptions answer: ${response.status}`);
  }
  return answer.value.result.data;
}
