import { Mm } from "./geometry.ts";

// req: setup.command
export const TABLE_SIZE_MIN = 300;
export const TABLE_SIZE_MAX = 3600;

// req: setup.command
export const TableLengthSchema = Mm.min(TABLE_SIZE_MIN).max(TABLE_SIZE_MAX);
