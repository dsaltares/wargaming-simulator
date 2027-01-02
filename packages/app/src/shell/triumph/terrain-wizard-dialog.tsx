import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import type { Side } from "@wargaming/core/triumph/battle.ts";
import { useId, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import { sideNames, sidePlayers } from "#/logic/triumph/battle-edges.ts";
import { replacesText } from "#/logic/triumph/import-list.ts";
import type { layOut as layOutCard } from "#/logic/triumph/terrain-layout.ts";
import { TOPOGRAPHY_NAMES, type Topography } from "#/logic/triumph/terrain-rules.ts";
import { canGoNext, placeable } from "#/logic/triumph/terrain-wizard.ts";
import {
  advantage,
  STEP_NAMES,
  scoreOptions,
  scoreSummary,
  terrainScore,
  WIZARD_STEPS,
  type WizardState,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { advantageLines } from "#/logic/triumph/terrain-wizard-text.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { useIsRolling, useTerrainIds } from "#/renderer/game-store-hooks.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { RollingStatus } from "#/shell/rolling-status.tsx";
import type { RollingStore } from "#/shell/rolling-store.ts";
import { TerrainCardStep } from "./terrain-card-step.tsx";
import { PiecesStep } from "./terrain-pieces-step.tsx";
import { type SideArmy, TopographyStep } from "./topography-step.tsx";
import {
  useFocusWhileRolling,
  useWizard,
  type WizardControls,
  type WizardOpening,
  type WizardProps,
} from "./use-wizard.ts";
import { NumberSelect, RollButton, RollResult, type StepProps } from "./wizard-controls.tsx";

export type TerrainWizardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose dice log the rolls go to, and whose terrain "Place terrain" replaces. */
  store: AppliedStore;
  /** Where the layout's choices are drawn from; the rolls' dice are the store's. */
  random: RandomSource;
  /** The current card of the "Terrain card" dialog, which the card drawn becomes. */
  cards: TerrainCardStore;
  /** The stores "Place terrain" turns terrain mode off in. */
  modes: TerrainModeStores;
  /** Lays the pieces out on a card; a test may make it fail. */
  layOut?: typeof layOutCard;
  newId?: () => EntityId;
  /** Set at a shared table, where a roll can be slow to arrive. */
  rolling?: RollingStore;
};

// req: tgen.open
/** The "Set up battle" wizard; it starts afresh, with the game's players, each time it opens. */
export function TerrainWizardDialog(props: TerrainWizardDialogProps) {
  const { open, onOpenChange } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100vh-2rem)] flex-col sm:max-w-3xl"
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Set up battle</DialogTitle>
          <DialogDescription>
            Roll for the battlefield and its terrain, step by step, for the game's first two
            players.
          </DialogDescription>
        </DialogHeader>
        <Wizard {...props} />
      </DialogContent>
    </Dialog>
  );
}

function openingOf(store: GameStore): WizardOpening | null {
  const game = store.getState();
  const players = playersOf(game);
  const names = sideNames(players);
  const sides = sidePlayers(players);
  if (names === null || sides === null) {
    return null;
  }
  const armyAt = (side: Side): SideArmy => ({
    listName: armyOf(game, sides[side].seat)?.list?.name,
    replaces: replacesText(game, sides[side].seat, names[side]),
  });
  return {
    players,
    names,
    factions: { a: sides.a.faction, b: sides.b.faction },
    seats: { a: sides.a.seat, b: sides.b.seat },
    armies: { a: armyAt("a"), b: armyAt("b") },
  };
}

// req: tgen.open, tgen.faction, battle.edges
/** The players' names and factions are read when the wizard opens. */
function Wizard(props: TerrainWizardDialogProps) {
  const [opening] = useState(() => openingOf(props.store));
  return opening === null ? null : <WizardSteps {...props} opening={opening} />;
}

// req: online.dialog-rolls
function WizardSteps(props: WizardProps) {
  const wizard = useWizard(props);
  const { state } = wizard;
  const rolling = useIsRolling(props.store);
  const content = useFocusWhileRolling(rolling);
  return (
    <>
      <div className="-mx-1 grid min-h-0 gap-6 overflow-y-auto px-1 sm:grid-cols-[10rem_1fr]">
        <fieldset ref={content} disabled={rolling} className="contents">
          <StepList current={state.step} />
          <CurrentStep
            wizard={wizard}
            store={props.store}
            random={props.random}
            armies={props.opening.armies}
          />
        </fieldset>
      </div>
      {props.rolling ? <RollingStatus rolling={props.rolling} /> : null}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        {state.step === "card" ? (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={rolling}
              onClick={() => wizard.dispatch({ type: "back" })}
            >
              Back
            </Button>
            <Button
              type="button"
              disabled={rolling || placeable(state) === null}
              onClick={wizard.place}
            >
              Place terrain
            </Button>
          </>
        ) : (
          <Button type="button" disabled={rolling || !canGoNext(state)} onClick={wizard.next}>
            Next
          </Button>
        )}
      </DialogFooter>
    </>
  );
}

// req: tgen.open
function StepList({ current }: { current: WizardState["step"] }) {
  const id = useId();
  return (
    <nav aria-labelledby={id}>
      <h3 id={id} className="sr-only">
        Steps
      </h3>
      <ol className="grid gap-1 text-sm">
        {WIZARD_STEPS.map((step, index) => (
          <li
            key={step}
            aria-current={step === current ? "step" : undefined}
            className="rounded-md px-2 py-1 text-muted-foreground aria-[current=step]:bg-accent aria-[current=step]:font-medium aria-[current=step]:text-accent-foreground"
          >
            {index + 1}. {STEP_NAMES[step]}
          </li>
        ))}
      </ol>
    </nav>
  );
}

type CurrentStepProps = {
  wizard: WizardControls;
  store: GameStore;
  random: RandomSource;
  armies: Record<Side, SideArmy>;
};

function CurrentStep({ wizard, store, random, armies }: CurrentStepProps) {
  const replaces = useTerrainIds(store).length > 0;
  const props = { state: wizard.state, dispatch: wizard.dispatch, onRoll: wizard.roll };
  switch (props.state.step) {
    case "pieces":
      return <PiecesStep state={props.state} dispatch={props.dispatch} random={random} />;
    case "card":
      return (
        <TerrainCardStep
          state={props.state}
          replaces={replaces}
          onDraw={wizard.draw}
          onTurn={wizard.turn}
          onLayOutAgain={wizard.layOutAgain}
        />
      );
    case "topography":
      return <TopographyStep {...props} armies={armies} />;
    case "advantage":
      return <AdvantageStep {...props} />;
    case "score":
      return <ScoreStep {...props} />;
  }
}

// req: tgen.advantage
function AdvantageStep({ state, onRoll }: StepProps) {
  return (
    <section aria-label="Tactical advantage" className="grid content-start gap-4">
      <p className="text-sm">Roll for each player, adding their maneuver rating.</p>
      <RollButton state={state} onRoll={onRoll} />
      <RollResult rolls={state.advantage.rolls} names={state.names} />
      <div className="grid gap-1 break-words text-sm">
        {advantageLines(state).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}

// req: tgen.score
function ScoreStep({ state, dispatch, onRoll }: StepProps) {
  const roll = state.score.roll;
  const score = terrainScore(state);
  const battlefield = state.topography.battlefield as Topography;
  const won = advantage(state);
  return (
    <section aria-label="Terrain score" className="grid content-start gap-4">
      <p className="break-words text-sm">
        {`The battlefield is ${TOPOGRAPHY_NAMES[battlefield]}.`}
        {won !== null && ` ${state.names[won.side]} may change the score by up to ${won.score}.`}
      </p>
      <RollButton state={state} onRoll={onRoll} />
      {roll !== null && score !== null && (
        <>
          <p className="text-sm">{`Rolled ${roll[0]} and ${roll[1]}, for ${roll[0] + roll[1]}.`}</p>
          <NumberSelect
            label="Change the score"
            value={score}
            options={scoreOptions(state)}
            onChange={(chosen) => dispatch({ type: "score", score: chosen })}
          />
          <p className="font-medium text-sm">{scoreSummary(battlefield, score)}</p>
        </>
      )}
    </section>
  );
}
