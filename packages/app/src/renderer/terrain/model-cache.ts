import type { Object3D } from "three";

export type ModelState =
  | { status: "loading"; model?: undefined }
  | { status: "ready"; model: Object3D }
  | { status: "failed"; model?: undefined };

export type LoadModel<Key extends string = string> = (key: Key) => Promise<Object3D>;

export type ModelCache<Key extends string = string> = {
  /** The model as far as it has loaded; the first call for a key starts its load. */
  get(key: Key): ModelState;
  /** Calls `listener` whenever a model becomes ready or fails; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
};

const LOADING: ModelState = { status: "loading" };
const FAILED: ModelState = { status: "failed" };

// req: terrain.models
/** A page-long cache of models: each key is loaded at most once, and never retried. */
export function createModelCache<Key extends string>(load: LoadModel<Key>): ModelCache<Key> {
  const states = new Map<Key, ModelState>();
  const listeners = new Set<() => void>();
  const settle = (key: Key, state: ModelState) => {
    states.set(key, state);
    for (const listener of listeners) {
      listener();
    }
  };
  return {
    get(key) {
      const known = states.get(key);
      if (known !== undefined) {
        return known;
      }
      states.set(key, LOADING);
      load(key).then(
        (model) => settle(key, { status: "ready", model }),
        () => settle(key, FAILED),
      );
      return LOADING;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Until the real loader lands, every model stays a placeholder.
export const loadNoModel: LoadModel = () => new Promise(() => {});
