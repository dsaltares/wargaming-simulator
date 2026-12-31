import type { Log, SendEmail } from "./email.ts";

// req: email.log
/** Sends nothing: prints each email's recipient, subject and text. */
export function createPrintedEmail(print: Log): SendEmail {
  return ({ to, subject, text }) => {
    print(`Email to ${to}\nSubject: ${subject}\n\n${text}`);
    return Promise.resolve({ ok: true });
  };
}
