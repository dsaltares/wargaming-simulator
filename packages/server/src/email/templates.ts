import { type EmailContent, layout } from "./layout.ts";

// req: email.content
export function confirmEmail(link: string): EmailContent {
  return layout("Confirm your email address", [
    {
      kind: "paragraph",
      text: "Someone signed up for Wargaming Simulator with this email address. To confirm it's yours, open this link:",
    },
    { kind: "link", label: "Confirm your email address", url: link },
    { kind: "paragraph", text: "The link works for 1 hour." },
  ]);
}

// req: email.content
/** For a sign-up with an address that has an account: links to sign in and to reset the password. */
export function accountExistsEmail(publicUrl: string): EmailContent {
  return layout("You already have an account", [
    {
      kind: "paragraph",
      text: "Someone tried to sign up for Wargaming Simulator with this email address, but it already has an account. To use it, sign in:",
    },
    { kind: "link", label: "Sign in", url: new URL("/sign-in", publicUrl).href },
    { kind: "paragraph", text: "If you've forgotten your password, you can reset it:" },
    {
      kind: "link",
      label: "Reset your password",
      url: new URL("/forgot-password", publicUrl).href,
    },
  ]);
}

// req: email.content
export function resetPasswordEmail(link: string): EmailContent {
  return layout("Reset your password", [
    {
      kind: "paragraph",
      text: "Someone asked to reset the password of your Wargaming Simulator account. To choose a new one, open this link:",
    },
    { kind: "link", label: "Choose a new password", url: link },
    { kind: "paragraph", text: "The link works once, for 1 hour." },
  ]);
}
