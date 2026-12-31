import type { Email, SendEmail } from "#/email/email.ts";

export type CollectedEmails = { sendEmail: SendEmail; emails: Email[] };

/** A `SendEmail` that keeps every email it is given, in order. */
export function collectEmails(): CollectedEmails {
  const emails: Email[] = [];
  return {
    emails,
    sendEmail: (email) => {
      emails.push(email);
      return Promise.resolve({ ok: true });
    },
  };
}

/** The first link in an email's text that leads to `publicUrl`. */
export function linkIn(email: Email | undefined, publicUrl: string): string {
  const link = email?.text.split(/\s+/).find((word) => word.startsWith(`${publicUrl}/`));
  if (link === undefined) {
    throw new Error(`No link to ${publicUrl} in ${email?.subject ?? "a missing email"}`);
  }
  return link;
}

/** The last link to `publicUrl` printed in a server's output. */
export function lastLinkIn(output: string, publicUrl: string): string {
  const link = output
    .split(/\s+/)
    .filter((word) => word.startsWith(`${publicUrl}/`))
    .at(-1);
  if (link === undefined) {
    throw new Error(`No link to ${publicUrl} in the output`);
  }
  return link;
}
