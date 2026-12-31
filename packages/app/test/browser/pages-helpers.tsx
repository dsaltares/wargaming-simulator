import { MemoryRouter, useLocation } from "react-router";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { AppRoutes } from "#/pages/app-routes.tsx";
import { AuthClientProvider } from "#/pages/auth-context.tsx";
import type { FakeAccount, FakeApi } from "./fake-api.ts";

export const ANA: FakeAccount = {
  email: "ana@example.com",
  password: "correct horse battery",
  username: "Ana",
};

function LocationProbe() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{`${pathname}${search}`}</output>;
}

/** The pages at `path`, as `main.tsx` shows them, asking `api` who is signed in. */
export async function openPage(api: FakeApi, path: string): Promise<void> {
  await cleanup();
  localStorage.clear();
  await render(
    <AuthClientProvider client={api.client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>
    </AuthClientProvider>,
  );
}

/** Waits until the page shown is at `path`. */
export async function expectLocation(path: string): Promise<void> {
  await expect.poll(() => page.getByTestId("location").element().textContent).toBe(path);
}

export const header = () => page.getByRole("banner");

/** Fills the sign-in form and submits it with Enter. */
export async function submitSignIn(email: string, password: string): Promise<void> {
  await userEvent.fill(page.getByLabelText("Email", { exact: true }), email);
  await userEvent.fill(page.getByLabelText("Password", { exact: true }), password);
  await userEvent.keyboard("{Enter}");
}
