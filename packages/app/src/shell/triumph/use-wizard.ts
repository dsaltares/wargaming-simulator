import type { Player } from "@wargaming/core/model/players.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import type { Side } from "@wargaming/core/triumph/battle.ts";
import { nanoid } from "nanoid";
import {
  type Dispatch,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import type { SideNames } from "#/logic/triumph/battle-edges.ts";
import { type CurrentCard, cardOf } from "#/logic/triumph/terrain-cards.ts";
import { layOut as layOutCard } from "#/logic/triumph/terrain-layout.ts";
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
  armiesFixed,
  type Layout,
  type SideFactions,
  type WizardAction,
  type WizardState,
  wizardFactions,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { placeTerrain } from "./place-terrain.ts";
import { saveFactions } from "./save-factions.ts";
import { drawCard, rollTwoD6, type UntilCancelled, untilCancelled } from "./terrain-rolls.ts";
import type { TerrainWizardDialogProps } from "./terrain-wizard-dialog.tsx";
import type { SideArmy } from "./topography-step.tsx";

// Replaced when the wizard mounts, before anything can roll.
const BEFORE_MOUNT: UntilCancelled = untilCancelled();

// req: online.dialog-rolls
/** The wizard's rolls' callbacks, which do nothing once it is closed. */
function useUntilClosed(): RefObject<UntilCancelled> {
  const guard = useRef(BEFORE_MOUNT);
  useEffect(() => {
    const opened = untilCancelled();
    guard.current = opened;
    return opened.cancel;
  }, []);
  return guard;
}

// req: online.dialog-rolls
/**
 * While rolling, the focus moves from the disabled content to the dialog, and back once enabled,
 * so that the keyboard keeps its place in the wizard.
 */
export function useFocusWhileRolling(rolling: boolean): RefObject<HTMLFieldSetElement | null> {
  const content = useRef<HTMLFieldSetElement>(null);
  const kept = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const dialog = content.current?.closest<HTMLElement>('[role="dialog"]');
    const focused = document.activeElement;
    if (rolling && focused instanceof HTMLElement && content.current?.contains(focused)) {
      kept.current = focused;
      dialog?.focus();
    } else if (!rolling && kept.current !== null && document.activeElement === dialog) {
      kept.current.focus();
      kept.current = null;
    }
  }, [rolling]);
  return content;
}

export type WizardControls = {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  roll: () => void;
  draw: () => void;
  turn: () => void;
  layOutAgain: () => void;
  next: () => void;
  place: () => void;
};

export type WizardProps = TerrainWizardDialogProps & { opening: WizardOpening };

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

// req: tgen.card, tgen.place, tgen.deploy, tgen.layout, tgen.save-factions, online.disconnected, online.dialog-rolls
export function useWizard(props: WizardProps): WizardControls {
  const { store, random, cards, layOut = layOutCard } = props;
  const untilClosed = useUntilClosed();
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
      rollTwoD6(
        store,
        untilClosed.current.wrap((dice) => dispatch({ type: "roll", dice })),
      );
    },
    draw: () => drawCard(store, untilClosed.current.wrap(show)),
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

export type WizardOpening = {
  players: readonly Player[];
  names: SideNames;
  factions: SideFactions;
  seats: Record<Side, Seat>;
  armies: Record<Side, SideArmy>;
};
