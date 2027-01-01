import { createContext, useContext } from "react";

/** Leaves the app for an address at another site, such as Google's sign-in page. */
export type OpenAddress = (url: string) => void;

const leavePage: OpenAddress = (url) => window.location.assign(url);

/** Browser tests can't leave the page, so they record the address instead. */
export const OpenAddressContext = createContext<OpenAddress>(leavePage);

export function useOpenAddress(): OpenAddress {
  return useContext(OpenAddressContext);
}
