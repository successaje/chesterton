import { describe, expect, it } from 'vitest';
import { normaliseFenceInput, validateFenceInput, type FenceInput } from '../src/core/validate';

const ok: FenceInput = { title: 'T', statement: 'S', rationale: 'R' };

describe('validateFenceInput', () => {
  it('accepts a minimal fence', () => {
    expect(validateFenceInput(ok)).toEqual([]);
  });

  it('requires title, statement and rationale, with length limits', () => {
    expect(validateFenceInput({ title: '', statement: ' ', rationale: '' }).map((e) => e.field)).toEqual(['title', 'statement', 'rationale']);
    expect(validateFenceInput({ ...ok, title: 'x'.repeat(121) })[0]!.message).toBe('Title must be 120 characters or fewer');
  });

  it('validates every check type', () => {
    const errors = validateFenceInput({
      ...ok,
      assumptions: [
        { text: 'a', tier: 'auto', role: 'condition', check: { type: 'jql_count', jql: ' ', op: '<', value: -1 } },
        { text: 'b', tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'nope', expect: 'open' } },
        { text: 'c', tier: 'auto', role: 'reason', check: { type: 'user_active', accountId: '' } },
        { text: 'd', tier: 'auto', role: 'reason', check: { type: 'date', op: 'before', date: 'soon' } },
        { text: 'e', tier: 'auto', role: 'reason', check: { type: 'graph', query: 'q', params: { team: '' }, expect: 'non_empty' } },
        { text: 'f', tier: 'auto', role: 'reason' },
        { text: '', tier: 'manual', role: 'reason', cadenceDays: 0 },
      ],
    });
    expect(errors.map((e) => e.message)).toEqual([
      'Write the JQL that finds the work items to count',
      'The limit must be zero or more',
      '"nope" is not a work item key',
      'Pick the person to watch',
      '"soon" is not a date',
      'Fill in "team"',
      'An automatic assumption needs a check',
      'Describe the assumption in a sentence',
      'Confirm between every 1 and 365 days',
    ]);
  });

  it('validates guards, linked issues and list sizes', () => {
    const errors = validateFenceInput({
      ...ok,
      guards: [
        { type: 'dependency', name: '', mode: 'warn' },
        { type: 'addition', pattern: '', mode: 'warn' },
      ],
      linkedIssues: ['bad key'],
      rejectedAlternatives: Array.from({ length: 51 }, (_, i) => `x${i}`),
    });
    expect(errors.map((e) => e.field)).toEqual(['rejectedAlternatives', 'linkedIssues.0', 'guards.0', 'guards.1']);
  });
});

describe('normaliseFenceInput', () => {
  it('trims, de-duplicates and drops empty scope entries', () => {
    expect(
      normaliseFenceInput({ ...ok, title: ' T ', linkedIssues: ['shop-1', 'SHOP-1 '], scope: { projects: [' SHOP ', ''], labels: [] } }),
    ).toMatchObject({ title: 'T', linkedIssues: ['SHOP-1'], scope: { projects: ['SHOP'] } });
  });
});
