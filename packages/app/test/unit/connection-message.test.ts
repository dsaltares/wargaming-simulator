import { describe, expect, it } from "vitest";
import {
  connectionMessage,
  OUT_OF_DATE_MESSAGE,
  RECONNECTING_MESSAGE,
} from "#/logic/connection-message.ts";

describe("the message about the connection", () => {
  it("[online.disconnected] says the table is reconnecting while it is disconnected", () => {
    expect(connectionMessage("disconnected")).toEqual({
      text: "Reconnecting… You can look around, but not change the table.",
      reload: false,
    });
    expect(RECONNECTING_MESSAGE).toBe(connectionMessage("disconnected")?.text);
  });

  it("[online.hash#outdated] asks for a reload once the page is out of date", () => {
    expect(connectionMessage("out-of-date")).toEqual({
      text: "This page is out of date. Reload it to go on.",
      reload: true,
    });
    expect(OUT_OF_DATE_MESSAGE).toBe(connectionMessage("out-of-date")?.text);
  });

  it("[online.reconnect] says nothing while connected", () => {
    expect(connectionMessage("connected")).toBeNull();
  });
});
