// req: army.points
/** Half points as the text of points: "3 points", "3.5 points", always in the plural. */
export function pointsText(halfPoints: number): string {
  return `${halfPoints / 2} points`;
}

// req: army.panel-army, army.import-dialog
/** "1 stand" or "<n> stands". */
export function standsText(count: number): string {
  return count === 1 ? "1 stand" : `${count} stands`;
}
