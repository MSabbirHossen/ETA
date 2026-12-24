const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'The email or password is not correct.',
  'auth/wrong-password': 'The email or password is not correct.',
  'auth/user-not-found': 'The email or password is not correct.',
  'auth/invalid-email': 'Enter a complete email address, such as name@example.com.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/weak-password': 'Use a longer password that is harder to guess.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, or reset your password.',
  'auth/user-disabled': 'This account is turned off. Contact the academy office.',
  'auth/network-request-failed': 'There is no connection. Check your internet and try again.',
  'auth/popup-closed-by-user': 'The Google window was closed before you finished signing in.',
  'auth/cancelled-popup-request': 'The Google window was closed before you finished signing in.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'Google sign-in is not set up for this web address yet.',
  'auth/operation-not-allowed': 'This way of signing in is not turned on yet.',
};

/** Turns a sign-in failure into something the person can act on */
export function describeAuthError(error: unknown, fallback: string): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && code.startsWith('auth/')) return MESSAGES[code] ?? fallback;
  return error instanceof Error && error.message ? error.message : fallback;
}
