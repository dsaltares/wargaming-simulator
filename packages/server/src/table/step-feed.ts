import type { Step } from "@wargaming/core/shared/step.ts";

export type StepFeed = {
  push: (step: Step) => void;
  /** The steps pushed, in order, each once, until `signal` aborts. */
  steps: (signal: AbortSignal) => AsyncGenerator<Step>;
};

// req: online.share
/** Holds a follower's steps from the moment it starts listening until it can send them. */
export function createStepFeed(): StepFeed {
  const waiting: Step[] = [];
  let wake = () => {};

  const arrival = (signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const done = () => {
        signal.removeEventListener("abort", done);
        resolve();
      };
      wake = done;
      signal.addEventListener("abort", done);
    });

  async function* steps(signal: AbortSignal): AsyncGenerator<Step> {
    while (!signal.aborted) {
      const step = waiting.shift();
      if (step === undefined) {
        await arrival(signal);
      } else {
        yield step;
      }
    }
  }

  return {
    push: (step) => {
      waiting.push(step);
      wake();
    },
    steps,
  };
}
