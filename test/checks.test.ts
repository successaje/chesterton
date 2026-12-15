import { describe, expect, it } from 'vitest';
import { compare, describeCheck, evaluateAssumption, evaluateCheck } from '../src/core/checks';
import { assumption, fakeFacts } from './helpers';

describe('compare', () => {
  it.each([
    [4, '<', 5, true],
    [5, '<', 5, false],
    [5, '<=', 5, true],
    [6, '>', 5, true],
    [5, '>=', 5, true],
    [5, '==', 5, true],
    [4, '!=', 5, true],
  ] as const)('%d %s %d is %s', (l, op, r, want) => {
    expect(compare(l, op, r)).toBe(want);
  });
});

describe('evaluateCheck', () => {
  it('holds when a JQL count is inside the limit', async () => {
    const jql = 'project = MOB AND labels = client';
    const ev = await evaluateCheck({ type: 'jql_count', jql, op: '<', value: 5 }, fakeFacts({ counts: { [jql]: 4 } }));
    expect(ev.state).toBe('holds');
    expect(ev.observed).toBe('4 work items match (needs < 5)');
  });

  it('breaks when a JQL count crosses the limit', async () => {
    const jql = 'project = MOB';
    const ev = await evaluateCheck({ type: 'jql_count', jql, op: '<', value: 5 }, fakeFacts({ counts: { [jql]: 6 } }));
    expect(ev.state).toBe('broken');
  });

  it('uses singular wording for one match', async () => {
    const ev = await evaluateCheck({ type: 'jql_count', jql: 'x', op: '>=', value: 1 }, fakeFacts({ counts: { x: 1 } }));
    expect(ev.observed).toBe('1 work item match (needs >= 1)');
  });

  it('checks that an incident is still open', async () => {
    const check = { type: 'issue_status', issueKey: 'INC-231', expect: 'open' } as const;
    expect((await evaluateCheck(check, fakeFacts({ issues: { 'INC-231': 'indeterminate' } }))).state).toBe('holds');
    expect((await evaluateCheck(check, fakeFacts({ issues: { 'INC-231': 'done' } }))).state).toBe('broken');
  });

  it('treats a missing work item as broken for status and existence checks', async () => {
    const facts = fakeFacts();
    expect((await evaluateCheck({ type: 'issue_status', issueKey: 'X-1', expect: 'open' }, facts)).state).toBe('broken');
    expect((await evaluateCheck({ type: 'issue_exists', issueKey: 'X-1' }, facts)).state).toBe('broken');
    expect((await evaluateCheck({ type: 'issue_exists', issueKey: 'X-1' }, fakeFacts({ issues: { 'X-1': 'new' } }))).state).toBe('holds');
  });

  it('checks that an owner is still active', async () => {
    const check = { type: 'user_active', accountId: 'u1', displayName: 'Priya' } as const;
    expect((await evaluateCheck(check, fakeFacts({ users: { u1: true } }))).observed).toBe('Priya is active');
    expect((await evaluateCheck(check, fakeFacts({ users: { u1: false } }))).state).toBe('broken');
    expect((await evaluateCheck(check, fakeFacts())).observed).toBe('Priya no longer has an account');
  });

  it('checks dates in both directions', async () => {
    const facts = fakeFacts({ now: '2026-12-15T00:00:00Z' });
    const before = await evaluateCheck({ type: 'date', op: 'before', date: '2027-01-15' }, facts);
    expect(before.state).toBe('holds');
    expect(before.observed).toBe('31 days until 2027-01-15');
    const passed = await evaluateCheck({ type: 'date', op: 'before', date: '2026-12-01' }, facts);
    expect(passed.state).toBe('broken');
    expect(passed.observed).toBe('2026-12-01 passed 14 days ago');
    expect((await evaluateCheck({ type: 'date', op: 'after', date: '2026-12-01' }, facts)).state).toBe('holds');
  });

  it('reports an unparseable date as unknown, not broken', async () => {
    const ev = await evaluateCheck({ type: 'date', op: 'before', date: 'next spring' }, fakeFacts());
    expect(ev.state).toBe('unknown');
  });

  it('checks Teamwork Graph queries', async () => {
    const base = { type: 'graph', query: 'team_owns_component', params: { team: 'Payments', component: 'checkout' } } as const;
    expect((await evaluateCheck({ ...base, expect: 'non_empty' }, fakeFacts({ graph: { team_owns_component: 2 } }))).state).toBe('holds');
    expect((await evaluateCheck({ ...base, expect: 'non_empty' }, fakeFacts())).state).toBe('broken');
    expect((await evaluateCheck({ ...base, expect: 'empty' }, fakeFacts())).state).toBe('holds');
  });

  it('never reports a failed API call as broken', async () => {
    const ev = await evaluateCheck({ type: 'issue_exists', issueKey: 'X-1' }, fakeFacts({ fail: true }));
    expect(ev.state).toBe('unknown');
    expect(ev.observed).toBe('Could not check: network down');
  });
});

describe('evaluateAssumption', () => {
  const now = '2026-12-15T09:00:00.000Z';

  it('runs the check for auto assumptions', async () => {
    const a = assumption({ id: 'a', check: { type: 'issue_exists', issueKey: 'K-1' } });
    expect((await evaluateAssumption(a, fakeFacts({ issues: { 'K-1': 'new' } }))).state).toBe('holds');
  });

  it('is unknown when an auto assumption has no check', async () => {
    expect((await evaluateAssumption(assumption({ id: 'a' }), fakeFacts())).state).toBe('unknown');
  });

  it('is due when a manual assumption was never confirmed', async () => {
    const a = assumption({ id: 'a', tier: 'manual' });
    expect((await evaluateAssumption(a, fakeFacts({ now }))).observed).toBe('Never confirmed');
  });

  it('holds while a confirmation is fresh, and is due once stale', async () => {
    const a = assumption({
      id: 'a',
      tier: 'manual',
      cadenceDays: 14,
      lastConfirmation: { at: '2026-12-10T09:00:00.000Z', answer: 'still_true' },
    });
    const fresh = await evaluateAssumption(a, fakeFacts({ now }));
    expect(fresh.state).toBe('holds');
    expect(fresh.observed).toBe('Confirmed 5 days ago; next check in 9 days');
    const stale = await evaluateAssumption(a, fakeFacts({ now: '2026-12-30T09:00:00.000Z' }));
    expect(stale.state).toBe('due');
  });

  it('is broken when a person said it is no longer true', async () => {
    const a = assumption({
      id: 'a',
      tier: 'source',
      lastConfirmation: { at: now, answer: 'no_longer_true', note: 'Vendor contract ended' },
    });
    const ev = await evaluateAssumption(a, fakeFacts({ now }));
    expect(ev.state).toBe('broken');
    expect(ev.observed).toBe('Marked no longer true: Vendor contract ended');
  });
});

describe('describeCheck', () => {
  it('describes every check type', () => {
    expect(describeCheck({ type: 'jql_count', jql: 'a', op: '<', value: 5 })).toBe('Work items matching `a` < 5');
    expect(describeCheck({ type: 'issue_status', issueKey: 'K-1', expect: 'open' })).toBe('K-1 is still open');
    expect(describeCheck({ type: 'issue_exists', issueKey: 'K-1' })).toBe('K-1 still exists');
    expect(describeCheck({ type: 'user_active', accountId: 'x', displayName: 'Ana' })).toBe('Ana is still an active user');
    expect(describeCheck({ type: 'date', op: 'after', date: '2027-01-01' })).toBe('Today is after 2027-01-01');
    expect(describeCheck({ type: 'graph', query: 'q', params: {}, expect: 'empty' })).toBe('Teamwork Graph query returns nothing');
  });
});
