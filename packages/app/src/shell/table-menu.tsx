import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import { MatSchema } from "@wargaming/core/model/mat.ts";
import { type ReactNode, useState } from "react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "#/components/ui/dropdown-menu.tsx";
import { MAT_ORDER, MATS } from "#/logic/mats.ts";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import { sidePlayers } from "#/logic/triumph/battle-edges.ts";
import { terrainCardsFit } from "#/logic/triumph/terrain-cards.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { usePlayers, useTable } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import type { ShowDeploymentStore } from "#/renderer/show-deployment-store.ts";
import { useShowDeployment } from "#/renderer/show-deployment-store-hooks.ts";
import {
  type BattleWizardStore,
  useBattleWizardOpen,
} from "#/renderer/triumph/battle-wizard-store.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import type { UnitsStore } from "#/renderer/units-store.ts";
import { useUnits } from "#/renderer/units-store-hooks.ts";
import type { RollingStore } from "./rolling-store.ts";
import { TableSetupDialog } from "./table-setup-dialog.tsx";
import { TerrainCardDialog } from "./triumph/terrain-card-dialog.tsx";
import { TerrainWizardDialog } from "./triumph/terrain-wizard-dialog.tsx";

export type TableMenuProps = {
  /** The game whose table the submenu sets up. */
  store: AppliedStore;
  /** The units the "Table setup" dialog's sizes are typed in. */
  units: UnitsStore;
  /** Whether the deployment is shown, which "Show deployment" shows and sets. */
  showDeployment: ShowDeploymentStore;
  /** Returns the camera to the initial overview, after a setup that changes the size. */
  onResetView: () => void;
  /** The current terrain card, which the "Terrain card" dialog shows and sets. */
  terrainCard: TerrainCardStore;
  /** Where the "Set up battle" wizard's layouts are drawn from. */
  random: RandomSource;
  /** Set at a shared table, where the dialogs' rolls can be slow to arrive. */
  rolling?: RollingStore;
  /** The stores the wizard's "Place terrain" turns terrain mode on in. */
  terrainModes: TerrainModeStores;
  /** Whether the "Set up battle" wizard is open, which "Set up battle…" opens. */
  battleWizard: BattleWizardStore;
};

/** The "Table" submenu's items, and its dialogs, which live outside the menu. */
export type TableMenu = { items: ReactNode; dialog: ReactNode };

// req: setup.dialog, mat.menu, deploy.show, setup.view, pack.table-menu, card.dialog, tgen.open
/**
 * The "Table" submenu: "Setup…", which opens the "Table setup" dialog, "Set up battle…" and
 * "Terrain card…" in a Triumph! game, the mats, then "Show deployment".
 */
export function useTableMenu(props: TableMenuProps): TableMenu {
  const { store, units, showDeployment, onResetView } = props;
  const [setupOpen, setSetupOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const wizardOpen = useBattleWizardOpen(props.battleWizard);
  const currentUnits = useUnits(units);
  const cards = terrainCardsFit(usePack(store).id, useTable(store));
  const twoPlayers = sidePlayers(usePlayers(store)) !== null;
  return {
    items: (
      <>
        <DropdownMenuItem onSelect={() => setSetupOpen(true)}>Setup…</DropdownMenuItem>
        {cards.offered && (
          <>
            <DropdownMenuItem
              disabled={!(cards.enabled && twoPlayers)}
              onSelect={() => props.battleWizard.setOpen(true)}
            >
              Set up battle…
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!cards.enabled} onSelect={() => setCardOpen(true)}>
              Terrain card…
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <MatRadioGroup store={store} />
        <DropdownMenuSeparator />
        <ShowDeploymentItem showDeployment={showDeployment} />
      </>
    ),
    dialog: (
      <>
        <TableSetupDialog
          open={setupOpen}
          onOpenChange={setSetupOpen}
          store={store}
          units={currentUnits}
          onDeploymentApplied={() => showDeployment.setShown(true)}
          onResize={onResetView}
        />
        <TerrainCardDialog
          open={cardOpen}
          onOpenChange={setCardOpen}
          store={store}
          cards={props.terrainCard}
          rolling={props.rolling}
        />
        <TerrainWizardDialog
          open={wizardOpen}
          onOpenChange={props.battleWizard.setOpen}
          store={store}
          random={props.random}
          cards={props.terrainCard}
          modes={props.terrainModes}
          rolling={props.rolling}
        />
      </>
    ),
  };
}

export type MatRadioGroupProps = {
  /** The game whose table mat the group shows and sets. */
  store: AppliedStore;
};

// req: mat.menu, mat.choose
/** The mats under "Mat", with the game's current mat marked. */
export function MatRadioGroup({ store }: MatRadioGroupProps) {
  const { mat } = useTable(store);
  const onValueChange = (value: string) => {
    const parsed = MatSchema.safeParse(value);
    if (parsed.success && parsed.data !== mat) {
      store.dispatch({ type: "table.set-mat", args: { mat: parsed.data } });
    }
  };
  return (
    <>
      <DropdownMenuLabel>Mat</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={mat} onValueChange={onValueChange}>
        {MAT_ORDER.map((option) => (
          <DropdownMenuRadioItem key={option} value={option}>
            {MATS[option].name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

// req: deploy.show
/** "Show deployment": checked while the deployment's zones, labels and lines are shown. */
function ShowDeploymentItem({ showDeployment }: { showDeployment: ShowDeploymentStore }) {
  const shown = useShowDeployment(showDeployment);
  return (
    <DropdownMenuCheckboxItem
      checked={shown}
      onCheckedChange={(checked) => showDeployment.setShown(checked)}
    >
      Show deployment
    </DropdownMenuCheckboxItem>
  );
}
