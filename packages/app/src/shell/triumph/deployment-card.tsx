import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { campKindOf } from "@wargaming/core/triumph/army.ts";
import type { CampKindId } from "@wargaming/core/triumph/camp.ts";
import { Button } from "#/components/ui/button.tsx";
import {
  battleAfter,
  type DeploymentAction,
  type DeploymentAdd,
  deploymentActions,
  deploymentAdd,
  deploymentShown,
  deploymentText,
  placeTroopsSeat,
  type ShownDeployment,
} from "#/logic/triumph/deployment-text.ts";
import type { AddUnitStore } from "#/renderer/add-unit-store.ts";
import { useGame } from "#/renderer/game-store-hooks.ts";
import type { ArmiesStore } from "#/renderer/triumph/armies-store.ts";

type DeploymentCardProps = { store: GameStore; addUnit: AddUnitStore; armies: ArmiesStore };

const ACTION_LABELS: Readonly<Record<DeploymentAction, string>> = {
  done: "Done",
  "late-camp": "Pack train: place it later",
  end: "End setup",
  finish: "Finish",
};

const ADD_LABELS: Readonly<Record<DeploymentAdd, string>> = {
  camp: "Add camp…",
  troops: "Add troops…",
};

// req: battle.advance, battle.late-camp
function setBattle(store: GameStore, { battle }: ShownDeployment, action: DeploymentAction) {
  store.dispatch({ type: "battle.set", args: { battle: battleAfter(battle, action) } });
}

// req: battle.add, army.camp-kind
function AddButton({
  add,
  camp,
  addUnit,
}: {
  add: DeploymentAdd | null;
  camp: CampKindId;
  addUnit: AddUnitStore;
}) {
  return add === null ? null : (
    <Button
      size="sm"
      variant="outline"
      onClick={(event) => addUnit.open(add === "camp" ? camp : "unit", event.currentTarget)}
    >
      {ADD_LABELS[add]}
    </Button>
  );
}

// req: army.card
function PlaceTroopsButton({ seat, armies }: { seat: Seat | null; armies: ArmiesStore }) {
  return seat === null ? null : (
    <Button size="sm" variant="outline" onClick={() => armies.show(seat)}>
      Place troops…
    </Button>
  );
}

// req: battle.card, battle.text, battle.flank, battle.advance, battle.late-camp, battle.add, army.card
/** The "Deployment" card at the top left of the 3D view, while the game's deployment shows. */
export function DeploymentCard({ store, addUnit, armies }: DeploymentCardProps) {
  const game = useGame(store);
  const deployment = deploymentShown(game);
  if (deployment === null) {
    return null;
  }
  const { step, heading, lines } = deploymentText(deployment);
  const { step: battleStep } = deployment.battle;
  return (
    <section
      aria-label="Deployment"
      className="absolute top-2 left-2 flex w-[calc(100%-1rem)] max-w-[320px] flex-col gap-2 rounded-md border bg-background p-3 text-sm shadow-lg"
    >
      <p className="text-muted-foreground text-xs">Step {step} of 6</p>
      <h2 className="font-semibold">{heading}</h2>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <div className="flex flex-wrap gap-2">
        <PlaceTroopsButton seat={placeTroopsSeat(game)} armies={armies} />
        <AddButton
          add={deploymentAdd(battleStep)}
          camp={campKindOf(deployment.list)}
          addUnit={addUnit}
        />
        {deploymentActions(battleStep).map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "done" || action === "finish" ? "default" : "outline"}
            onClick={() => setBattle(store, deployment, action)}
          >
            {ACTION_LABELS[action]}
          </Button>
        ))}
      </div>
    </section>
  );
}
