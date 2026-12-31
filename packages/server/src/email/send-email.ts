import type { EmailDependencies, EmailSettings, SendEmail } from "./email.ts";
import { createPrintedEmail } from "./printed-email.ts";
import { createResendEmail } from "./resend-email.ts";

// req: email.send
// req: email.log
/** Resend when both settings are present; otherwise every email is printed. */
export function createSendEmail(
  settings: EmailSettings,
  dependencies: EmailDependencies,
): SendEmail {
  const { resendApiKey, emailFrom } = settings;
  if (resendApiKey === undefined || emailFrom === undefined) {
    return createPrintedEmail(dependencies.print);
  }
  return createResendEmail({
    apiKey: resendApiKey,
    from: emailFrom,
    logError: dependencies.logError,
    fetch: dependencies.fetch ?? fetch,
  });
}

// req: email.log
/** The names of the settings Resend needs and doesn't have. */
export function missingEmailSettings(settings: EmailSettings): string[] {
  return [
    ...(settings.resendApiKey === undefined ? ["RESEND_API_KEY"] : []),
    ...(settings.emailFrom === undefined ? ["EMAIL_FROM"] : []),
  ];
}
