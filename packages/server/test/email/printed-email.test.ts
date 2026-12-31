import { afterEach, describe, expect, it } from "vitest";
import { createSendEmail, missingEmailSettings } from "#/email/send-email.ts";
import { confirmEmail } from "#/email/templates.ts";
import { Browser } from "#test/support/browser.ts";
import { lastLinkIn } from "#test/support/emails.ts";
import {
  type Started,
  startServer,
  stopServer,
  waitForOutput,
} from "#test/support/spawn-server.ts";

const LINK = "https://wargames.example/confirm/token-abc";
let running: Started | undefined;

afterEach(async () => {
  if (running) {
    await stopServer(running.child);
    running = undefined;
  }
});

describe("without an email service", () => {
  it.each([
    [{ resendApiKey: undefined, emailFrom: undefined }],
    [{ resendApiKey: "key1", emailFrom: undefined }],
    [{ resendApiKey: undefined, emailFrom: "noreply@wargames.example" }],
  ])("prints the recipient, subject and text and calls nothing with %j", async (settings) => {
    const printed: string[] = [];
    const fetchStub = (): Promise<Response> => Promise.reject(new Error("no request expected"));
    const sendEmail = createSendEmail(settings, {
      print: (message) => printed.push(message),
      logError: () => undefined,
      fetch: fetchStub,
    });

    const result = await sendEmail({ to: "ana@example.com", ...confirmEmail(LINK) });

    expect(result).toEqual({ ok: true });
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain("ana@example.com");
    expect(printed[0]).toContain("Confirm your email address");
    expect(printed[0]).toContain(LINK);
  });

  it("names the missing settings", () => {
    expect(missingEmailSettings({ resendApiKey: undefined, emailFrom: "a@b.c" })).toEqual([
      "RESEND_API_KEY",
    ]);
    expect(missingEmailSettings({ resendApiKey: "key1", emailFrom: undefined })).toEqual([
      "EMAIL_FROM",
    ]);
    expect(missingEmailSettings({ resendApiKey: "key1", emailFrom: "a@b.c" })).toEqual([]);
  });

  it("[email.log#local] a local server prints the confirmation email, and its link confirms the account", async () => {
    running = await startServer({ port: "9195" });
    const publicUrl = "http://localhost:9195";
    const browser = new Browser(publicUrl);

    expect((await browser.signUp("ana@example.com", "correct horse battery")).status).toBe(200);
    const output = await waitForOutput(running.output, "Confirm your email address");
    const link = lastLinkIn(output, publicUrl);
    await browser.open(link);

    expect(output).toContain("ana@example.com");
    expect(link).toContain("token=");
    expect(await browser.user()).toMatchObject({ email: "ana@example.com", emailVerified: true });
  });

  it("[email.log#warning] a production server with only EMAIL_FROM starts and warns naming RESEND_API_KEY", async () => {
    running = await startServer({
      port: "9193",
      nodeEnv: "production",
      betterAuthUrl: "https://wargames.example",
      betterAuthSecret: "a-production-secret-of-32-characters-or-more",
      emailFrom: "Wargaming Simulator <noreply@wargames.example>",
    });

    expect(running.stderr).toContain("RESEND_API_KEY");
    expect(running.stderr).not.toContain("EMAIL_FROM");
  });

  it("a server outside production doesn't warn", async () => {
    running = await startServer({ port: "9194", emailFrom: "noreply@wargames.example" });

    expect(running.stderr).not.toContain("RESEND_API_KEY");
  });
});
