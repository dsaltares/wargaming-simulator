import { z } from "zod";
import type { Stand } from "./game-state.ts";
import type { Unit } from "./unit.ts";

// req: token.unit-tokens, token.kinds
export const TOKEN_KINDS = [
  "activated",
  "pinned",
  "suppressed",
  "shaken",
  "disordered",
  "fleeing",
  "charged",
  "engaged",
  "overwatch",
  "hidden",
  "fatigue",
  "objective",
  "supported",
  "screened",
  "garrisoned",
  "moved",
] as const;
export const TokenKindSchema = z.enum(TOKEN_KINDS);
export type TokenKind = z.infer<typeof TokenKindSchema>;

export const MAX_TOKEN_COUNT = 99;
const TokenCountSchema = z.int().min(1).max(MAX_TOKEN_COUNT);

export const UnitTokenSchema = z.strictObject({ kind: TokenKindSchema, count: TokenCountSchema });
export type UnitToken = z.infer<typeof UnitTokenSchema>;

export const UnitTokensSchema = z
  .array(UnitTokenSchema)
  .min(1)
  .superRefine((tokens, ctx) => {
    tokens.forEach(({ kind }, index) => {
      const previous = tokens[index - 1];
      if (previous !== undefined && catalogueIndex(kind) <= catalogueIndex(previous.kind)) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: "Token kinds appear at most once, in catalogue order",
        });
      }
    });
  });

// req: token.wounds
export const WoundsSchema = TokenCountSchema;

function catalogueIndex(kind: TokenKind): number {
  return TOKEN_KINDS.indexOf(kind);
}

export function tokenCount(unit: Unit, kind: TokenKind): number {
  return unit.tokens?.find((token) => token.kind === kind)?.count ?? 0;
}

// req: token.optional
export function withToken(unit: Unit, kind: TokenKind, count: number): Unit {
  const others = (unit.tokens ?? []).filter((token) => token.kind !== kind);
  const tokens = count > 0 ? sortTokens([...others, { kind, count }]) : others;
  const { tokens: _old, ...rest } = unit;
  return tokens.length > 0 ? { ...rest, tokens } : rest;
}

// req: token.optional
export function withWounds(stand: Stand, wounds: number): Stand {
  const { wounds: _old, ...rest } = stand;
  return wounds > 0 ? { ...rest, wounds } : rest;
}

export function sumTokens(units: readonly Unit[]): UnitToken[] {
  return TOKEN_KINDS.flatMap((kind) => {
    const total = units.reduce((sum, unit) => sum + tokenCount(unit, kind), 0);
    return total > 0 ? [{ kind, count: Math.min(total, MAX_TOKEN_COUNT) }] : [];
  });
}

function sortTokens(tokens: UnitToken[]): UnitToken[] {
  return tokens.sort((a, b) => catalogueIndex(a.kind) - catalogueIndex(b.kind));
}
