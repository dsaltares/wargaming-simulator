// req: history.keys
/** Whether a platform name, as `navigator.userAgentData.platform` or `navigator.platform` gives it, is macOS. */
export function isMac(platform: string): boolean {
  return /^mac/i.test(platform);
}
