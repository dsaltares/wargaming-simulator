/**
 * Whether the page bakes each mat's sky: yes unless the query string asks for
 * `?lighting=basic`, which the end-to-end tests use because baking is slow on software GL.
 */
export function advancedLightingOf(search: string): boolean {
  return new URLSearchParams(search).get("lighting") !== "basic";
}
