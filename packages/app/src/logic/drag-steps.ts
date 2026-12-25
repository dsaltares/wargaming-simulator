type DragSteps<State, Event, Result> = {
  idle: State;
  start: (press: Extract<Event, { type: "press" }>) => State;
  move: (move: Extract<Event, { type: "move" }>) => Result;
  release: () => Result;
};

/** Runs the step of a drag for the event: only an idle drag starts, and a cancel drops it. */
export function reduceDragSteps<
  State extends { kind: "idle" | "dragging" },
  Event extends { type: "press" | "move" | "release" | "cancel" },
  Result extends { state: State },
>(state: State, event: Event, steps: DragSteps<State, Event, Result>): Result | { state: State } {
  if (isType(event, "press")) {
    return { state: state.kind === "idle" ? steps.start(event) : state };
  }
  if (isType(event, "move")) {
    return steps.move(event);
  }
  return event.type === "release" ? steps.release() : { state: steps.idle };
}

function isType<Event extends { type: string }, Type extends Event["type"]>(
  event: Event,
  type: Type,
): event is Extract<Event, { type: Type }> {
  return event.type === type;
}
