import { NeedsAuthenticationError } from '@forge/api';
import { describe, expect, it } from 'vitest';
import { needsConsent } from '../src/forge/consent';

describe('needsConsent', () => {
  it('recognises the error Forge raises before a person has allowed access', () => {
    expect(needsConsent(new NeedsAuthenticationError('Authentication Required', 'atlassian-token-service-key'))).toBe(true);
  });

  it('leaves every other error alone', () => {
    expect(needsConsent(new Error('Authentication Required'))).toBe(false);
    expect(needsConsent('NEEDS_AUTHENTICATION_ERR')).toBe(false);
    expect(needsConsent(undefined)).toBe(false);
  });
});
