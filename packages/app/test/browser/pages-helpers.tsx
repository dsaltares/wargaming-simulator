import { MemoryRouter, type NavigateFunction, useLocation, useNavigate } from "react-router";
import { expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup, render } from "vitest-browser-react";
import { ApiProvider } from "#/pages/api-provider.tsx";
import { AppRoutes } from "#/pages/app-routes.tsx";
import type { FakeAccount, FakeApi } from "./fake-api.ts";

export const ANA: FakeAccount = {
  email: "ana@example.com",
  password: "correct horse battery",
  username: "Ana",
};

let probeNavigate: NavigateFunction | null = null;

function LocationProbe() {
  const { pathname, search, state } = useLocation();
  probeNavigate = useNavigate();
  return (
    <output data-testid="location" data-state={state === null ? "none" : "some"}>
      {`${pathname}${search}`}
    </output>
  );
}

/** The pages at `path`, as `main.tsx` shows them, asking `api` who is signed in; `stored` starts in localStorage. */
export async function openPage(
  api: FakeApi,
  path: string,
  stored: Record<string, string> = {},
): Promise<void> {
  await cleanup();
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) {
    localStorage.setItem(key, value);
  }
  await render(
    <ApiProvider clients={api.clients}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <LocationProbe />
      </MemoryRouter>
    </ApiProvider>,
  );
}

/** Waits until the page shown is at `path`. */
export async function expectLocation(path: string): Promise<void> {
  // A lazy page's first import, under load, can take longer than the default second.
  await expect
    .poll(() => page.getByTestId("location").element().textContent, { timeout: 5000 })
    .toBe(path);
}

/** Follows a link to `path`, in the pages' own history. */
export async function goTo(path: string): Promise<void> {
  await probeNavigate?.(path);
}

/** The browser's Back button, in the pages' own history. */
export async function goBack(): Promise<void> {
  await probeNavigate?.(-1);
}

/** Whether the history entry shown carries a state besides its address: `"none"` or `"some"`. */
export function locationState(): string | null {
  return page.getByTestId("location").element().getAttribute("data-state");
}

export const header = () => page.getByRole("banner");

/** Fills the sign-in form and submits it with Enter. */
export async function submitSignIn(email: string, password: string): Promise<void> {
  await userEvent.fill(page.getByLabelText("Email", { exact: true }), email);
  await userEvent.fill(page.getByLabelText("Password", { exact: true }), password);
  await userEvent.keyboard("{Enter}");
}
