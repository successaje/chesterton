/**
 * Forge raises NEEDS_AUTHENTICATION_ERR when someone uses the app for the
 * first time and hasn't yet allowed it to act as them. That error must reach
 * the platform, which then shows the "Allow access" prompt and retries; if we
 * turn it into an ordinary error message, the person is stuck.
 */
export const NEEDS_AUTHENTICATION_ERR = 'NEEDS_AUTHENTICATION_ERR';

export function needsConsent(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === NEEDS_AUTHENTICATION_ERR;
}
