import { expect } from "vitest";

const VP8X_ALPHA = 0x10;

export type WebpHeader = { width: number; height: number; alpha: boolean };

export function readWebpHeader(bytes: Buffer): WebpHeader {
  expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
  expect(bytes.toString("ascii", 8, 16)).toBe("WEBPVP8X");
  return {
    alpha: (bytes.readUInt8(20) & VP8X_ALPHA) !== 0,
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  };
}
