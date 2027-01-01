import { expect } from "vitest";
import { page } from "vitest/browser";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { createTerrainStore } from "#/renderer/terrain-store.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import {
  TerrainWizardDialog,
  type TerrainWizardDialogProps,
} from "#/shell/triumph/terrain-wizard-dialog.tsx";
import { renderDialog } from "#test/browser/dialog-helpers.tsx";
import { resetTheme } from "#test/browser/theme-helpers.tsx";

/** Shows the "Set up battle" wizard of `store`'s game alone. */
export async function renderWizard(
  store: AppliedStore,
  random: () => number,
  options: Pick<TerrainWizardDialogProps, "layOut"> = {},
): Promise<void> {
  await resetTheme();
  const cards = createTerrainCardStore();
  const modes = {
    terrain: createTerrainStore(),
    selection: { dispatch: () => {} },
    measure: { dispatch: () => {} },
  };
  await renderDialog((opened) => (
    <TerrainWizardDialog
      {...opened}
      {...options}
      store={store}
      random={random}
      cards={cards}
      modes={modes}
    />
  ));
  await expect.element(page.getByRole("dialog", { name: "Set up battle" })).toBeVisible();
}
