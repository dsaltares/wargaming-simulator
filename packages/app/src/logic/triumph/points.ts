// req: army.points
/** Half points as the text of points: "3 points", "3.5 points", always in the plural. */
export function pointsText(halfPoints: number): string {
  return `${halfPoints / 2} points`;
}
