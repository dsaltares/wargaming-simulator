import type { BetterAuthOptions } from "better-auth";
import { type IRateLimiterOptions, RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";

export type LimitSettings = {
  /** On in production only, so development and the end-to-end tests are never refused (design §2). */
  enabled: boolean;
  /** Headers a proxy in front sets to the visitor's IP address, in order; empty trusts none. */
  ipAddressHeaders: string[];
};

/** Which emails a request asks for: confirmations and "You already have an account" share one count. */
export type EmailKind = "confirmation" | "reset";

export type EmailLimits = {
  /** Counts one request for `address`'s emails of `kind`, and says whether it is within the limit. */
  allowRequest: (kind: EmailKind, address: string) => Promise<boolean>;
  /** Counts one confirmation or "You already have an account" email against the daily total. */
  allowDailyEmail: () => Promise<boolean>;
};

type RateLimitOptions = NonNullable<BetterAuthOptions["rateLimit"]>;
type RateLimitStorage = NonNullable<RateLimitOptions["customStorage"]>;
type AdvancedOptions = NonNullable<BetterAuthOptions["advanced"]>;
type IpAddressOptions = NonNullable<AdvancedOptions["ipAddress"]>;

const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 60 * MINUTE_SECONDS;
const DAY_SECONDS = 24 * HOUR_SECONDS;

// req: account.limits
const ADDRESS_LIMIT: IRateLimiterOptions = { points: 3, duration: HOUR_SECONDS };
// req: account.limits-total
const DAILY_LIMIT: IRateLimiterOptions = { points: 80, duration: DAY_SECONDS };
const SIGN_IN_RULE = { window: MINUTE_SECONDS, max: 5 };
// req: account.google-limits
const GOOGLE_START_RULE = { window: MINUTE_SECONDS, max: 5 };
const EMAIL_REQUEST_RULE = { window: 15 * MINUTE_SECONDS, max: 5 };
const DAILY_KEY = "all";

/** Set by the server to the connection's address, replacing whatever the visitor sent. */
export const CONNECTION_ADDRESS_HEADER = "x-wargaming-connection-address";
/** Set on a sign-up over its address's limit, so it shows its usual page and sends nothing. */
export const EMAIL_REFUSED_HEADER = "x-wargaming-email-refused";

// req: account.limits
// req: account.limits-total
export function createEmailLimits(enabled: boolean): EmailLimits {
  if (!enabled) {
    return { allowRequest: async () => true, allowDailyEmail: async () => true };
  }
  const perAddress: Record<EmailKind, RateLimiterMemory> = {
    confirmation: new RateLimiterMemory(ADDRESS_LIMIT),
    reset: new RateLimiterMemory(ADDRESS_LIMIT),
  };
  const daily = new RateLimiterMemory(DAILY_LIMIT);
  return {
    allowRequest: (kind, address) => consume(perAddress[kind], address.trim().toLowerCase()),
    allowDailyEmail: () => consume(daily, DAILY_KEY),
  };
}

// req: account.limits
export function isEmailRefused(request: Request | undefined): boolean {
  return request?.headers.has(EMAIL_REFUSED_HEADER) ?? false;
}

// req: account.limits-total
// req: account.google-limits
/**
 * Better Auth's limiter, per IP address. Every rule it would apply by default is either replaced
 * here or looser than the spec's; reading the session is never limited.
 */
export function rateLimitOptions(enabled: boolean): RateLimitOptions {
  return {
    enabled,
    customStorage: createRateLimitStorage(),
    customRules: {
      "/sign-in/email": SIGN_IN_RULE,
      "/sign-in/social": GOOGLE_START_RULE,
      "/sign-up/email": EMAIL_REQUEST_RULE,
      "/send-verification-email": EMAIL_REQUEST_RULE,
      "/verify-email": EMAIL_REQUEST_RULE,
      "/request-password-reset": EMAIL_REQUEST_RULE,
      "/reset-password": EMAIL_REQUEST_RULE,
      "/get-session": false,
    },
  };
}

// req: account.limits-total
/** The configured headers first; without one, the connection's address, which the visitor can't make up. */
export function ipAddressOptions(settings: LimitSettings): IpAddressOptions {
  return { ipAddressHeaders: [...settings.ipAddressHeaders, CONNECTION_ADDRESS_HEADER] };
}

/** Kept by each server rather than in Better Auth's one store for the whole process. */
function createRateLimitStorage(): RateLimitStorage {
  const limiters = new Map<string, RateLimiterMemory>();
  return {
    consume: async (key, { window, max }) => {
      const id = `${max}/${window}`;
      const limiter = limiters.get(id) ?? new RateLimiterMemory({ points: max, duration: window });
      limiters.set(id, limiter);
      const refusal = await refusalOf(limiter, key);
      return refusal === null
        ? { allowed: true, retryAfter: null }
        : { allowed: false, retryAfter: Math.ceil(refusal.msBeforeNext / 1000) };
    },
  };
}

export async function consume(limiter: RateLimiterMemory, key: string): Promise<boolean> {
  return (await refusalOf(limiter, key)) === null;
}

/** `null` when the request is within the limit; the limiter's answer when it isn't. */
async function refusalOf(limiter: RateLimiterMemory, key: string): Promise<RateLimiterRes | null> {
  try {
    await limiter.consume(key);
    return null;
  } catch (error) {
    if (error instanceof RateLimiterRes) {
      return error;
    }
    throw error;
  }
}
