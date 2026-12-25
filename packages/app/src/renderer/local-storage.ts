import type { GetStorage } from "#/logic/browser-storage.ts";

export const getLocalStorage: GetStorage = () => localStorage;
