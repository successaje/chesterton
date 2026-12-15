import { describe, expect, it } from 'vitest';
import { decideStatus, evaluateFence } from '../src/core/status';
import type { AssumptionResult } from '../src/core/status';
import type { EvaluationState } from '../src/core/types';
import { assumption, fakeFacts, fence } from './helpers';

const at = '2026-12-15T09:00:00.000Z';
function r(id: string, role: 'reason' | 'condition', state: EvaluationState): AssumptionResult {
  return { assumption: assumption({ id, role, text: id }), evaluation: { state, observed: `${id} ${state}`, checkedAt: at } };
}

describe('decideStatus', () => {
  it('stands when everything holds', () => {
    expect(decideStatus(fence(), [r('a', 'reason', 'holds'), r('b', 'condition', 'holds')]).status).toBe('standing');
  });

  it('stands with no assumptions at all', () => {
    expect(decideStatus(fence(), []).explanation).toBe('No assumptions to check');
  });

  it('is safe to remove when every reason is gone', () => {
    const d = decideStatus(fence(), [r('incident open', 'reason', 'broken')]);
    expect(d.status).toBe('safe_to_remove');
    expect(d.explanation).toBe('The reason it exists is gone: incident open broken');
  });

  it('is not safe to remove while one reason still holds', () => {
    expect(decideStatus(fence(), [r('a', 'reason', 'broken'), r('b', 'reason', 'holds')]).status).toBe('standing');
  });

  it('goes under review when a condition breaks', () => {
    const d = decideStatus(fence(), [r('a', 'reason', 'holds'), r('fewer than 5 clients', 'condition', 'broken')]);
    expect(d.status).toBe('under_review');
    expect(d.explanation).toContain('"fewer than 5 clients" is no longer true');
  });

  it('prefers safe to remove over under review', () => {
    expect(decideStatus(fence(), [r('a', 'reason', 'broken'), r('b', 'condition', 'broken')]).status).toBe('safe_to_remove');
  });

  it('never changes status because of unknown or due results', () => {
    const d = decideStatus(fence(), [r('a', 'reason', 'unknown'), r('b', 'condition', 'due')]);
    expect(d.status).toBe('standing');
    expect(d.attention).toHaveLength(2);
  });

  it('keeps terminal statuses', () => {
    expect(decideStatus(fence({ status: 'retired' }), [r('a', 'reason', 'broken')]).status).toBe('retired');
    expect(decideStatus(fence({ status: 'superseded' }), [r('a', 'condition', 'broken')]).status).toBe('superseded');
  });
});

describe('evaluateFence', () => {
  it('evaluates assumptions, stores results and reports the transition', async () => {
    const f = fence({
      assumptions: [
        assumption({ id: 'a1', role: 'reason', check: { type: 'issue_status', issueKey: 'INC-231', expect: 'open' } }),
      ],
    });
    const out = await evaluateFence(f, fakeFacts({ issues: { 'INC-231': 'done' } }));
    expect(out.changed).toBe(true);
    expect(out.previousStatus).toBe('standing');
    expect(out.fence.status).toBe('safe_to_remove');
    expect(out.fence.assumptions[0]!.lastEvaluation?.state).toBe('broken');
    expect(out.fence.updatedAt).toBe(at);
  });

  it('leaves updatedAt alone when nothing changed', async () => {
    const f = fence({ assumptions: [assumption({ id: 'a1', check: { type: 'issue_exists', issueKey: 'K-1' } })] });
    const out = await evaluateFence(f, fakeFacts({ issues: { 'K-1': 'new' } }));
    expect(out.changed).toBe(false);
    expect(out.fence.updatedAt).toBe(f.updatedAt);
  });

  it('keeps the last result of skipped assumptions', async () => {
    const kept = { state: 'holds' as const, observed: 'seen by a user', checkedAt: '2026-12-14T00:00:00.000Z' };
    const f = fence({
      assumptions: [
        assumption({ id: 'g', check: { type: 'graph', query: 'q', params: {}, expect: 'non_empty' }, lastEvaluation: kept }),
      ],
    });
    const out = await evaluateFence(f, fakeFacts({ fail: true }), { keep: (a) => a.check?.type === 'graph' });
    expect(out.fence.assumptions[0]!.lastEvaluation).toEqual(kept);
  });
});
