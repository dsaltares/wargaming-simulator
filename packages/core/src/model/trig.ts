// req: state.trig
const FACINGS = 3600;
const SCALE = 1e9;

/** Rounds to 9 decimals; `+ 0` turns -0 into 0. */
function roundTrig(value: number): number {
  return Math.round(value * SCALE) / SCALE + 0;
}

function buildTable(fn: (radians: number) => number): Float64Array {
  const table = new Float64Array(FACINGS);
  for (let facing = 0; facing < FACINGS; facing++) {
    table[facing] = roundTrig(fn((facing * Math.PI) / 1800));
  }
  return table;
}

const SINES = buildTable(Math.sin);
const COSINES = buildTable(Math.cos);

/** The sine of a facing in tenths of a degree (an integer 0–3599), the same in every engine. */
export function sinF(facing: number): number {
  return SINES[facing] ?? Number.NaN;
}

/** The cosine of a facing in tenths of a degree (an integer 0–3599), the same in every engine. */
export function cosF(facing: number): number {
  return COSINES[facing] ?? Number.NaN;
}
