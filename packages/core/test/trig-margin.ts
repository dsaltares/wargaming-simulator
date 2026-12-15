const FACINGS = 3600;
const MARGIN = 1e-4;

function nearMidpoint(value: number): boolean {
  const scaled = value * 1e9;
  return Math.abs(scaled - Math.floor(scaled) - 0.5) < MARGIN;
}

/**
 * Facings whose unrounded sine or cosine, in the running engine and scaled by 10⁹, lies within
 * 10⁻⁴ of a k + 0.5 (state.trig#margin). Shared by the core tests and the engines smoke.
 */
export function facingsNearMidpoint(): number[] {
  return Array.from({ length: FACINGS }, (_, facing) => facing).filter((facing) => {
    const radians = (facing * Math.PI) / 1800;
    return nearMidpoint(Math.sin(radians)) || nearMidpoint(Math.cos(radians));
  });
}
