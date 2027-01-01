import { installFakeGoogle } from "./fake-google.ts";

// Loaded with `node --import` by the end-to-end server, so its requests to Google get the fake's answers.
installFakeGoogle();
