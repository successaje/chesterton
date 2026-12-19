import { describe, expect, it } from 'vitest';
import { age, initials, plural, relative, personName, rememberNames } from './format';

const NOW = Date.parse('2026-12-15T12:00:00Z');

describe('format', () => {
  it('relative time reads naturally', () => {
    expect(relative('2026-12-15T11:59:30Z', NOW)).toBe('just now');
    expect(relative('2026-12-14T12:00:00Z', NOW)).toBe('yesterday');
    expect(relative('2026-12-25T12:00:00Z', NOW)).toBe('in 10 days');
  });
  it('age picks a sensible unit', () => {
    expect(age('2026-12-15T08:00:00Z', NOW)).toBe('today');
    expect(age('2026-11-15T12:00:00Z', NOW)).toBe('30 days');
    expect(age('2024-12-15T12:00:00Z', NOW)).toBe('2.0 years');
  });
  it('initials and plurals', () => {
    expect(initials('Priya Shah')).toBe('PS');
    expect(plural(1, 'fence')).toBe('1 fence');
    expect(plural(3, 'fence')).toBe('3 fences');
  });
});

describe('personName', () => {
  it('uses names Jira returned, and falls back without one', () => {
    expect(personName('acc-jira-1')).toBe('Teammate');
    rememberNames({ 'acc-jira-1': 'Aje Success' });
    expect(personName('acc-jira-1')).toBe('Aje Success');
    expect(personName(undefined)).toBe('Someone');
  });
});
