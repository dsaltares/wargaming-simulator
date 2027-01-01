import { readFileSync } from "node:fs";
import { inject, vi } from "vitest";
import { lastLinkIn } from "#test/support/emails.ts";

const EMAIL_TIMEOUT_MS = 10_000;

/** How much the server has printed so far, to find only the emails printed after it. */
export const printedSoFar = () => readFileSync(inject("serverOutputFile"), "utf8").length;

/** Waits until the server has printed an email to `to` with this subject, and returns its link. */
export async function linkInEmail(
  to: string,
  subject: string,
  printedBefore: number,
): Promise<string> {
  const baseUrl = inject("baseUrl");
  return await vi.waitFor(
    () => {
      const printed = readFileSync(inject("serverOutputFile"), "utf8").slice(printedBefore);
      const start = printed.lastIndexOf(`Email to ${to}\nSubject: ${subject}`);
      if (start === -1) {
        throw new Error(`No email "${subject}" to ${to} yet`);
      }
      return lastLinkIn(printed.slice(start), baseUrl);
    },
    { timeout: EMAIL_TIMEOUT_MS },
  );
}
