import { z } from "zod";

// req: player.state
export const MAX_PLAYERS = 8;
export const SeatSchema = z.int().min(1).max(MAX_PLAYERS);
export type Seat = z.infer<typeof SeatSchema>;

// req: player.unit
export const UnitSeatSchema = z.int().min(2).max(MAX_PLAYERS);
