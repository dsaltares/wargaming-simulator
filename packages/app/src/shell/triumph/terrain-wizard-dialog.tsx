import type { GameStore } from "@wargaming/core/game-store.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { type Dispatch, useId, useReducer, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Label } from "#/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { RandomSource } from "#/logic/dice-draw.ts";
import type { TerrainModeStores } from "#/logic/terrain-mode.ts";
import { edgeLabel, SIDES, type SideNames, sideNames } from "#/logic/triumph/battle-edges.ts";
import { type CurrentCard, cardOf } from "#/logic/triumph/terrain-cards.ts";
import { layOut as layOutCard } from "#/logic/triumph/terrain-layout.ts";
import { TOPOGRAPHIES, TOPOGRAPHY_NAMES, type Topography } from "#/logic/triumph/terrain-rules.ts";
import {
  type Army,
  advantage,
  advantageLines,
  armiesFixed,
  battlefieldOptions,
  type Contest,
  canGoNext,
  canRoll,
  contestLines,
  higher,
  invaded,
  type Layout,
  layoutPieces,
  placeable,
  RATINGS,
  STEP_NAMES,
  scoreOptions,
  scoreSummary,
  startWizard,
  TIE_TEXT,
  terrainScore,
  WIZARD_STEPS,
  type WizardAction,
  type WizardState,
  wizardReducer,
} from "#/logic/triumph/terrain-wizard.ts";
import { useTerrainIds } from "#/renderer/game-store-hooks.ts";
import type { TerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { placeTerrain } from "./place-terrain.ts";
import { TerrainCardStep } from "./terrain-card-step.tsx";
import { PiecesStep } from "./terrain-pieces-step.tsx";
import { drawCard, rollTwoD6 } from "./terrain-rolls.ts";

export type TerrainWizardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The game whose dice log the rolls go to, and whose terrain "Place terrain" replaces. */
  store: GameStore;
  /** Where the rolls' dice, and the layout's choices, are drawn from. */
  random: RandomSource;
  /** The current card of the "Terrain card" dialog, which the card drawn becomes. */
  cards: TerrainCardStore;
  /** The stores "Place terrain" turns terrain mode on in. */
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

type WizardProps = TerrainWizardDialogProps & { names: SideNames };

// req: tgen.card, tgen.place, tgen.layout
function useWizard(props: WizardProps): Wizard {
  const { store, random, cards, layOut = layOutCard } = props;
  const [state, dispatch] = useReducer(wizardReducer, props.names, startWizard);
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
    roll: () => dispatch({ type: "roll", dice: rollTwoD6(store, random) }),
    draw: () => show(drawCard(store, random)),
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
      if (layout !== null && placeTerrain({ ...props.modes, store }, layout, props.newId)) {
        props.onOpenChange(false);
      }
    },
  };
}

// req: tgen.open, battle.edges
/** The players' names are read when the wizard opens. */
function Wizard(props: TerrainWizardDialogProps) {
  const [names] = useState(() => sideNames(playersOf(props.store.getState())));
  return names === null ? null : <WizardSteps {...props} names={names} />;
}

function WizardSteps(props: WizardProps) {
  const wizard = useWizard(props);
  const { state } = wizard;
  return (
    <>
      <div className="-mx-1 grid min-h-0 gap-6 overflow-y-auto px-1 sm:grid-cols-[10rem_1fr]">
        <StepList current={state.step} />
        <CurrentStep wizard={wizard} store={props.store} random={props.random} />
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

type StepProps = {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  onRoll: () => void;
};

type CurrentStepProps = { wizard: Wizard; store: GameStore; random: RandomSource };

function CurrentStep({ wizard, store, random }: CurrentStepProps) {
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
      return <TopographyStep {...props} />;
    case "advantage":
      return <AdvantageStep {...props} />;
    case "score":
      return <ScoreStep {...props} />;
  }
}

// req: tgen.armies, tgen.topography
function TopographyStep({ state, dispatch, onRoll }: StepProps) {
  const fixed = armiesFixed(state);
  return (
    <section aria-label="Topography" className="grid content-start gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {SIDES.map((side) => (
          <ArmyFields
            key={side}
            legend={edgeLabel(state.names, side)}
            army={state.armies[side]}
            disabled={fixed}
            onChange={(army) => dispatch({ type: "army", side, army })}
          />
        ))}
      </div>
      <RollButton state={state} onRoll={onRoll} />
      <RollResult rolls={state.topography.rolls} names={state.names} />
      <Battlefield state={state} dispatch={dispatch} />
    </section>
  );
}

type ArmyFieldsProps = {
  legend: string;
  army: Army;
  disabled: boolean;
  onChange: (army: Army) => void;
};

// req: tgen.armies
function ArmyFields({ legend, army, disabled, onChange }: ArmyFieldsProps) {
  const toggle = (topography: Topography, checked: boolean) => {
    const rest = army.topographies.filter((each) => each !== topography);
    onChange({ ...army, topographies: checked ? [...rest, topography] : rest });
  };
  return (
    <fieldset className="grid min-w-0 content-start gap-3 rounded-md border p-3">
      <legend className="max-w-full break-words px-1 font-medium text-sm">{legend}</legend>
      <NumberSelect
        label="Invasion rating"
        value={army.invasion}
        options={RATINGS}
        disabled={disabled}
        onChange={(invasion) => onChange({ ...army, invasion })}
      />
      <NumberSelect
        label="Maneuver rating"
        value={army.maneuver}
        options={RATINGS}
        disabled={disabled}
        onChange={(maneuver) => onChange({ ...army, maneuver })}
      />
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium text-sm">Home topography</legend>
        <div className="grid grid-cols-2 gap-2">
          {TOPOGRAPHIES.map((topography) => (
            <TopographyBox
              key={topography}
              topography={topography}
              checked={army.topographies.includes(topography)}
              disabled={disabled}
              onChange={(checked) => toggle(topography, checked)}
            />
          ))}
        </div>
      </fieldset>
    </fieldset>
  );
}

type TopographyBoxProps = {
  topography: Topography;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

function TopographyBox({ topography, checked, disabled, onChange }: TopographyBoxProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(state) => onChange(state === true)}
      />
      <Label htmlFor={id}>{TOPOGRAPHY_NAMES[topography]}</Label>
    </div>
  );
}

type NumberSelectProps = {
  label: string;
  value: number | null;
  options: readonly number[];
  disabled?: boolean;
  onChange: (value: number) => void;
};

function NumberSelect({ label, value, options, disabled, onChange }: NumberSelectProps) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value === null ? "" : String(value)}
        disabled={disabled}
        onValueChange={(chosen) => onChange(Number(chosen))}
      >
        <SelectTrigger id={id}>
          <SelectValue>{value}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={String(option)}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function RollButton({ state, onRoll }: { state: WizardState; onRoll: () => void }) {
  return (
    <div>
      <Button type="button" variant="outline" disabled={!canRoll(state)} onClick={onRoll}>
        Roll
      </Button>
    </div>
  );
}

// req: tgen.topography, tgen.advantage
/** The step's last roll: both dice and both scores, and whether it was a tie. */
function RollResult({ rolls, names }: { rolls: readonly Contest[]; names: SideNames }) {
  const last = rolls.at(-1);
  if (last === undefined) {
    return null;
  }
  return (
    <div className="grid gap-1 break-words text-sm">
      {contestLines(last, names).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {higher(last) === null && <p className="font-medium">{TIE_TEXT}</p>}
    </div>
  );
}

// req: tgen.topography
function Battlefield({ state, dispatch }: Omit<StepProps, "onRoll">) {
  const id = useId();
  const side = invaded(state);
  const options = battlefieldOptions(state);
  const battlefield = state.topography.battlefield;
  if (side === null) {
    return null;
  }
  return (
    <div className="grid gap-2 break-words text-sm">
      <p>{`The battle is in ${state.names[side]}'s homeland.`}</p>
      {options.length === 1 ? (
        <p>{`The battlefield is ${TOPOGRAPHY_NAMES[options[0] as Topography]}.`}</p>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor={id}>Battlefield</Label>
          <Select
            value={battlefield ?? ""}
            onValueChange={(chosen) =>
              dispatch({ type: "battlefield", topography: chosen as Topography })
            }
          >
            <SelectTrigger id={id}>
              <SelectValue placeholder="Choose the battlefield">
                {battlefield === null ? null : TOPOGRAPHY_NAMES[battlefield]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {options.map((topography) => (
                <SelectItem key={topography} value={topography}>
                  {TOPOGRAPHY_NAMES[topography]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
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
