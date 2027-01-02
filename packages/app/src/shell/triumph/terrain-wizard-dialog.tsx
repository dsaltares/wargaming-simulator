import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { type Player, playersOf } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { armyOf } from "@wargaming/core/triumph/army.ts";
import type { Side } from "@wargaming/core/triumph/battle.ts";
import { nanoid } from "nanoid";
import { type Dispatch, useId, useReducer, useState } from "react";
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
import { type SideNames, sideNames, sidePlayers } from "#/logic/triumph/battle-edges.ts";
import { replacesText } from "#/logic/triumph/import-list.ts";
import { type CurrentCard, cardOf } from "#/logic/triumph/terrain-cards.ts";
import { layOut as layOutCard } from "#/logic/triumph/terrain-layout.ts";
import { TOPOGRAPHY_NAMES, type Topography } from "#/logic/triumph/terrain-rules.ts";
import {
  canGoNext,
  layoutPieces,
  placeable,
  startingBattle,
  startWizard,
  wizardImportCommands,
  wizardReducer,
} from "#/logic/triumph/terrain-wizard.ts";
import {
  advantage,
  armiesFixed,
  type Layout,
  type SideFactions,
  STEP_NAMES,
  scoreOptions,
  scoreSummary,
  terrainScore,
  WIZARD_STEPS,
  type WizardAction,
  type WizardState,
  wizardFactions,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { advantageLines } from "#/logic/triumph/terrain-wizard-text.ts";
import type { AppliedStore } from "#/renderer/applied-store.ts";
import { useTerrainIds } from "#/renderer/game-store-hooks.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { placeTerrain } from "./place-terrain.ts";
import { saveFactions } from "./save-factions.ts";
import { TerrainCardStep } from "./terrain-card-step.tsx";
import { PiecesStep } from "./terrain-pieces-step.tsx";
import { drawCard, rollTwoD6 } from "./terrain-rolls.ts";
import { type SideArmy, TopographyStep } from "./topography-step.tsx";
import { NumberSelect, RollButton, RollResult, type StepProps } from "./wizard-controls.tsx";

export type TerrainWizardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose dice log the rolls go to, and whose terrain "Place terrain" replaces. */
  store: AppliedStore;
  /** Where the rolls' dice, and the layout's choices, are drawn from. */
  random: RandomSource;
  /** The current card of the "Terrain card" dialog, which the card drawn becomes. */
  cards: TerrainCardStore;
  /** The stores "Place terrain" turns terrain mode off in. */
  modes: TerrainModeStores;
  /** Lays the pieces out on a card; a test may make it fail. */
  layOut?: typeof layOutCard;
  newId?: () => EntityId;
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

type Wizard = {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  roll: () => void;
  draw: () => void;
  turn: () => void;
  layOutAgain: () => void;
  next: () => void;
  place: () => void;
};

type WizardProps = TerrainWizardDialogProps & { opening: WizardOpening };

// req: tgen.save-factions, army.wizard
/** The first roll saves the factions chosen, then imports the lists; rolling again after a tie applies nothing more. */
function saveBeforeFirstRoll(props: WizardProps, state: WizardState): void {
  const { store, opening, newId = nanoid } = props;
  if (state.step !== "topography" || armiesFixed(state)) {
    return;
  }
  saveFactions(
    store,
    opening.players,
    wizardFactions(state),
    wizardImportCommands(state, opening.seats, newId),
  );
}

// req: tgen.card, tgen.place, tgen.deploy, tgen.layout, tgen.save-factions, online.disconnected
function useWizard(props: WizardProps): Wizard {
  const { store, random, cards, layOut = layOutCard } = props;
  const [state, dispatch] = useReducer(wizardReducer, props.opening, ({ names, factions }) =>
    startWizard(names, factions),
  );
  const lay = (current: CurrentCard): Layout =>
    state.pieces === null ? null : layOut(cardOf(current), layoutPieces(state.pieces), random);
  const show = (current: CurrentCard) => {
    cards.setCard(current);
    dispatch({ type: "card", card: { current, layout: lay(current) } });
  };
  const drawn = state.card?.current;
  return {
    state,
    dispatch,
    roll: () => {
      saveBeforeFirstRoll(props, state);
      const dice = rollTwoD6(store, random);
      if (dice !== null) {
        dispatch({ type: "roll", dice });
      }
    },
    draw: () => {
      const drawnCard = drawCard(store, random);
      if (drawnCard !== null) {
        show(drawnCard);
      }
    },
    turn: () => drawn !== undefined && show({ ...drawn, turned: !drawn.turned }),
    layOutAgain: () => drawn !== undefined && dispatch({ type: "layout", layout: lay(drawn) }),
    next: () => {
      dispatch({ type: "next" });
      if (state.step === "pieces" && drawn !== undefined && canGoNext(state)) {
        dispatch({ type: "layout", layout: lay(drawn) });
      }
    },
    place: () => {
      const layout = placeable(state);
      const battle = startingBattle(state);
      const placement = layout === null || battle === null ? null : { battle, layout };
      if (placement !== null && placeTerrain({ ...props.modes, store }, placement, props.newId)) {
        props.onOpenChange(false);
      }
    },
  };
}

type WizardOpening = {
  players: readonly Player[];
  names: SideNames;
  factions: SideFactions;
  seats: Record<Side, Seat>;
  armies: Record<Side, SideArmy>;
};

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

function WizardSteps(props: WizardProps) {
  const wizard = useWizard(props);
  const { state } = wizard;
  return (
    <>
      <div className="-mx-1 grid min-h-0 gap-6 overflow-y-auto px-1 sm:grid-cols-[10rem_1fr]">
        <StepList current={state.step} />
        <CurrentStep
          wizard={wizard}
          store={props.store}
          random={props.random}
          armies={props.opening.armies}
        />
      </div>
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
              onClick={() => wizard.dispatch({ type: "back" })}
            >
              Back
            </Button>
            <Button type="button" disabled={placeable(state) === null} onClick={wizard.place}>
              Place terrain
            </Button>
          </>
        ) : (
          <Button type="button" disabled={!canGoNext(state)} onClick={wizard.next}>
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
  wizard: Wizard;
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
