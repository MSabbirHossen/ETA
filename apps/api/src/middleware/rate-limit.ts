import { rateLimit } from 'express-rate-limit';
import type { ApiErrorResponse } from '@eta/types';

const body: ApiErrorResponse = {
  success: false,
  message: 'Too many requests. Please wait a moment and try again.',
  code: 'TOO_MANY_REQUESTS',
};

/**
 * Per-IP limits. They are generous because a whole classroom can share one address;
 * they exist to stop scripts, not to meter normal use. Counters live in this process,
 * so with several instances the effective limit is multiplied by the instance count.
 */
function perMinute(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: body,
    skip: () => process.env.NODE_ENV === 'test',
  });
}

export const globalRateLimit = perMinute(1500);
/** For unauthenticated lookups that could be used to guess codes. */
export const lookupRateLimit = perMinute(60);
export const authRateLimit = perMinute(120);
