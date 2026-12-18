import { expect } from "vitest";
import { type Locator, userEvent } from "vitest/browser";

/** Where the toolbar and its menus are found: `page`, or a render's screen. */
export type Screen = Pick<Locator, "getByRole">;

/** An item's label without its shortcut hint. */
function itemLabel(item: Element): string {
  const copy = item.cloneNode(true);
  if (!(copy instanceof Element)) {
    return "";
  }
  for (const hint of copy.querySelectorAll('[data-slot="dropdown-menu-shortcut"]')) {
    hint.remove();
  }
  return copy.textContent?.trim() ?? "";
}

/** The item of an open menu whose label, without its hint, is `label`. */
export function menuItem(menu: Locator, label: string): HTMLElement {
  const item = [...menu.element().querySelectorAll<HTMLElement>('[role^="menuitem"]')].find(
    (found) => itemLabel(found) === label,
  );
  if (item === undefined) {
    throw new Error(`No "${label}" item in the menu`);
  }
  return item;
}

/** The labels of an open menu's items, without their hints, top to bottom. */
export function menuLabels(menu: Locator): string[] {
  return [...menu.element().querySelectorAll('[role^="menuitem"]')].map(itemLabel);
}

/**
 * Opens the toolbar menu named `menu`, then each submenu in `submenus` with ArrowRight on its
 * focused item; returns the last menu opened.
 */
export async function openToolbarMenu(
  screen: Screen,
  menu: string,
  ...submenus: string[]
): Promise<Locator> {
  await userEvent.click(
    screen.getByRole("toolbar").getByRole("button", { name: menu, exact: true }),
  );
  let open = screen.getByRole("menu", { name: menu, exact: true });
  await expect.element(open).toBeVisible();
  for (const submenu of submenus) {
    menuItem(open, submenu).focus();
    await userEvent.keyboard("{ArrowRight}");
    open = screen.getByRole("menu", { name: submenu, exact: true });
    await expect.element(open).toBeVisible();
  }
  return open;
}

/** Opens the toolbar menu named `menu` and its submenus along `path`, and chooses the last item. */
export async function chooseToolbarItem(
  screen: Screen,
  menu: string,
  ...path: [...submenus: string[], item: string]
): Promise<void> {
  const submenus = path.slice(0, -1);
  const item = path.at(-1) ?? "";
  const open = await openToolbarMenu(screen, menu, ...submenus);
  await userEvent.click(menuItem(open, item));
}

/** A heading or an item of an open menu. */
export type MenuEntry = { heading: string } | { item: string };

/** An open menu's headings and items, without their hints, top to bottom. */
export function menuOutline(menu: Locator): MenuEntry[] {
  const entries = menu
    .element()
    .querySelectorAll('[data-slot="dropdown-menu-label"], [role^="menuitem"]');
  return [...entries].map((entry) =>
    entry.getAttribute("data-slot") === "dropdown-menu-label"
      ? { heading: entry.textContent?.trim() ?? "" }
      : { item: itemLabel(entry) },
  );
}

/** Whether a menu item shows disabled. */
export function isDisabled(item: Element): boolean {
  return item.getAttribute("aria-disabled") === "true" || item.hasAttribute("data-disabled");
}

/** Whether the item at the end of `path` in the toolbar menu `menu` is enabled; closes the menus after reading it. */
export async function toolbarItemEnabled(
  screen: Screen,
  menu: string,
  ...path: [...submenus: string[], item: string]
): Promise<boolean> {
  const open = await openToolbarMenu(screen, menu, ...path.slice(0, -1));
  const enabled = !isDisabled(menuItem(open, path.at(-1) ?? ""));
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();
  return enabled;
}
