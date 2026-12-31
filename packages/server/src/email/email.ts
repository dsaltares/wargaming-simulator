export type Email = { to: string; subject: string; html: string; text: string };
export type SendResult = { ok: true } | { ok: false; reason: string };
/** Sends one email. Never throws: a failure is logged and returned. */
export type SendEmail = (email: Email) => Promise<SendResult>;
export type Log = (message: string) => void;

export type EmailSettings = { resendApiKey: string | undefined; emailFrom: string | undefined };
export type EmailDependencies = { print: Log; logError: Log; fetch?: typeof fetch };
