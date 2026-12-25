import { z } from "zod";
import { storedChoice } from "./browser-storage.ts";

// req: snap.storage
export const SNAP_STORAGE_KEY = "wargaming.snap";

// req: snap.storage, snap.toggle
export const { load: loadSnap, save: saveSnap } = storedChoice(SNAP_STORAGE_KEY, z.boolean(), true);
