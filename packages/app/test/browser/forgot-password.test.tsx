import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createFakeApi } from "./fake-api.ts";
import { ANA, expectLocation, openPage } from "./pages-helpers.tsx";

const LINK_SENT =
  "If that address has an account, a link is on its way. It works once, for 1 hour.";
const UNREACHABLE = "The server can't be reached. Try again in a moment.";
const TOO_MANY = "Too many attempts. Try again later.";

const resetRequests = (requests: string[]) =>
  requests.filter((request) => request === "POST /api/auth/request-password-reset");

async function askForLink(email: string): Promise<void> {
  await userEvent.fill(page.getByLabelText("Email", { exact: true }), email);
  await userEvent.click(page.getByRole("button", { name: "Email me a link", exact: true }));
}

describe("asking for a password reset", () => {
  it("[account.forgot#known] ana@example.com shows the message, and one Reset your password goes to her address", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/forgot-password");

    await askForLink(ANA.email);

    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(LINK_SENT);
    expect(api.emails).toEqual([{ to: ANA.email, subject: "Reset your password" }]);
  });

  it("[account.forgot#unknown] nobody@example.com shows the same message, and no email is sent", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/forgot-password");

    await askForLink("nobody@example.com");

    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(LINK_SENT);
    expect(resetRequests(api.requests)).toHaveLength(1);
    expect(api.emails).toEqual([]);
  });

  it("[email.failure#refused] shows the same message whatever became of the email, since the server answers alike", async () => {
    const answers: string[] = [];
    for (const accounts of [[ANA], []]) {
      const api = createFakeApi({ accounts });
      await openPage(api, "/forgot-password");

      await askForLink(ANA.email);

      await expect.element(page.getByRole("main").getByRole("status")).toBeVisible();
      answers.push(page.getByRole("main").element().textContent ?? "");
    }
    expect(answers[1]).toBe(answers[0]);
    expect(answers[0]).toContain(LINK_SENT);
  });

  it("[account.forgot] works signed in, without leaving the page", async () => {
    const api = createFakeApi({ accounts: [ANA], signedInAs: ANA.email });
    await openPage(api, "/forgot-password");

    await askForLink(ANA.email);

    await expect.element(page.getByRole("main").getByRole("status")).toHaveTextContent(LINK_SENT);
    await expectLocation("/forgot-password");
  });

  it("sends nothing for an invalid address", async () => {
    const api = createFakeApi({ accounts: [ANA] });
    await openPage(api, "/forgot-password");

    await askForLink("ana");

    await expect
      .element(page.getByLabelText("Email", { exact: true }))
      .toHaveAccessibleDescription("Enter an email address");
    expect(resetRequests(api.requests)).toEqual([]);
  });

  it("[account.limits#address] says when there were too many attempts, and stays on the form", async () => {
    const api = createFakeApi({
      accounts: [ANA],
      refusals: { "POST /api/auth/request-password-reset": 429 },
    });
    await openPage(api, "/forgot-password");

    await askForLink(ANA.email);

    await expect.element(page.getByRole("alert")).toHaveTextContent(TOO_MANY);
    await expect
      .element(page.getByRole("button", { name: "Email me a link", exact: true }))
      .toBeVisible();
  });

  it("says the server can't be reached when every request fails", async () => {
    await openPage(createFakeApi({ down: true }), "/forgot-password");

    await askForLink(ANA.email);

    await expect.element(page.getByRole("alert")).toHaveTextContent(UNREACHABLE);
  });
});
