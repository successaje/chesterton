import { describe, expect, it } from 'vitest';
import { FenceService, NotFound, ValidationFailed } from '../src/app/service';
import { InMemoryFenceRepository } from '../src/storage/repository';
import type { FenceInput } from '../src/core/validate';
import { fakeFacts } from './helpers';

let ids = 0;
function setup(now = '2026-12-15T09:00:00.000Z') {
  const repo = new InMemoryFenceRepository();
  const service = new FenceService(repo, () => new Date(now), () => `id-${++ids}`);
  return { repo, service };
}

const retryInput: FenceInput = {
  title: '  Keep the checkout retry loop ',
  statement: 'Payment calls retry three times with backoff.',
  rationale: 'INC-231: one failed call dropped 4% of orders.',
  rejectedAlternatives: ['single attempt', ' ', 'single attempt'],
  guards: [{ type: 'removal', pattern: 'withRetry', glob: 'src/checkout/**', mode: 'block' }],
  assumptions: [
    { text: 'The provider still times out under load', tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'INC-231', expect: 'open' } },
    { text: 'Checkout volume justifies it', tier: 'manual', role: 'condition', cadenceDays: 30 },
  ],
  linkedIssues: ['inc-231'],
};

describe('FenceService', () => {
  it('creates a fence with a key, normalised input and an audit event', async () => {
    const { service } = setup();
    const f = await service.create(retryInput, 'u-lead', { kind: 'incident', issueKey: 'INC-231' });
    expect(f).toMatchObject({
      key: 'FENCE-1',
      title: 'Keep the checkout retry loop',
      rejectedAlternatives: ['single attempt'],
      linkedIssues: ['INC-231'],
      status: 'standing',
      ownerAccountId: 'u-lead',
    });
    expect(f.assumptions.every((a) => a.id)).toBe(true);
    const { events, intact } = await service.history('FENCE-1');
    expect(events.map((e) => e.type)).toEqual(['created']);
    expect(intact).toBe(true);
  });

  it('rejects invalid input with field-level errors', async () => {
    const { service } = setup();
    const err = await service.create({ ...retryInput, title: '', guards: [{ type: 'path', glob: ' ', mode: 'warn' }] }, 'u').catch((e) => e);
    expect(err).toBeInstanceOf(ValidationFailed);
    expect((err as ValidationFailed).errors.map((e) => e.field)).toEqual(['title', 'guards.0']);
  });

  it('finds fences by id or key and reports missing ones', async () => {
    const { service } = setup();
    const f = await service.create(retryInput, 'u');
    expect((await service.get(f.id)).key).toBe('FENCE-1');
    expect((await service.get('fence-1')).id).toBe(f.id);
    await expect(service.get('FENCE-99')).rejects.toBeInstanceOf(NotFound);
  });

  it('wakes a fence up when its reason goes away', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    const result = await service.evaluate('FENCE-1', fakeFacts({ issues: { 'INC-231': 'done' } }));
    expect(result.status).toBe('safe_to_remove');
    const { events } = await service.history('FENCE-1');
    expect(events.at(-1)).toMatchObject({ type: 'status_changed', data: { from: 'standing', to: 'safe_to_remove' } });
  });

  it('evaluates all live fences and returns only the ones that changed', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await service.create({ ...retryInput, title: 'Second', assumptions: [] }, 'u');
    const { checked, changed } = await service.evaluateAll(fakeFacts({ issues: { 'INC-231': 'indeterminate' } }));
    expect(checked).toBe(2);
    expect(changed).toEqual([]);
  });

  it('records confirmations and reopens the decision when a person says no', async () => {
    const { service } = setup();
    const f = await service.create(retryInput, 'u');
    const manual = f.assumptions[1]!;
    const yes = await service.confirm('FENCE-1', manual.id, 'still_true', 'u-cfo', fakeFacts({ issues: { 'INC-231': 'new' } }));
    expect(yes.status).toBe('standing');
    const no = await service.confirm('FENCE-1', manual.id, 'no_longer_true', 'u-cfo', fakeFacts(), 'Volume dropped 80%');
    expect(no.status).toBe('under_review');
    expect(no.fence.assumptions[1]!.lastConfirmation).toMatchObject({ answer: 'no_longer_true', byAccountId: 'u-cfo', note: 'Volume dropped 80%' });
    const { events } = await service.history('FENCE-1');
    expect(events.filter((e) => e.type === 'confirmed')).toHaveLength(2);
  });

  it('refuses to confirm an automatic assumption', async () => {
    const { service } = setup();
    const f = await service.create(retryInput, 'u');
    await expect(service.confirm('FENCE-1', f.assumptions[0]!.id, 'still_true', 'u', fakeFacts())).rejects.toBeInstanceOf(ValidationFailed);
    await expect(service.confirm('FENCE-1', 'nope', 'still_true', 'u', fakeFacts())).rejects.toBeInstanceOf(NotFound);
  });

  it('keeps evaluations of unchanged assumptions on update', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    const evaluated = (await service.evaluate('FENCE-1', fakeFacts({ issues: { 'INC-231': 'new' } }))).fence;
    const updated = await service.update('FENCE-1', { ...retryInput, title: 'Renamed', assumptions: evaluated.assumptions }, 'u');
    expect(updated.title).toBe('Renamed');
    expect(updated.assumptions[0]!.lastEvaluation?.state).toBe('holds');
  });

  it('links work items idempotently', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await service.link('FENCE-1', 'shop-9', 'u');
    const f = await service.link('FENCE-1', 'SHOP-9', 'u');
    expect(f.linkedIssues).toEqual(['INC-231', 'SHOP-9']);
  });

  it('supersedes and retires fences', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await service.create({ ...retryInput, title: 'Retry via the SDK' }, 'u');
    await expect(service.supersede('FENCE-1', 'FENCE-1', 'u')).rejects.toBeInstanceOf(ValidationFailed);
    const old = await service.supersede('FENCE-1', 'FENCE-2', 'u');
    expect(old).toMatchObject({ status: 'superseded', supersededBy: 'FENCE-2' });
    await expect(service.retire('FENCE-2', 'u', ' ')).rejects.toBeInstanceOf(ValidationFailed);
    expect((await service.retire('FENCE-2', 'u', 'Moved to the SDK')).status).toBe('retired');
  });

  it('records overrides with a reason', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await expect(service.recordOverride('FENCE-1', 'u', 'SHOP-12', '')).rejects.toBeInstanceOf(ValidationFailed);
    const e = await service.recordOverride('FENCE-1', 'u', 'SHOP-12', 'Load test proves it is fine');
    expect(e).toMatchObject({ type: 'override', data: { where: 'SHOP-12', reason: 'Load test proves it is fine' } });
  });

  it('shows attached fences and contradictions for a work item', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u', { kind: 'incident', issueKey: 'INC-231' });
    await service.create(
      { title: 'Postgres for order data', statement: 'Orders live in Postgres.', rationale: 'Transactions.', rejectedAlternatives: ['MongoDB'] },
      'u',
    );
    const own = await service.forIssue('INC-231', { title: 'Payment provider timeouts' });
    expect(own.attached.map((f) => f.key)).toEqual(['FENCE-1']);
    const other = await service.forIssue('SHOP-50', { title: 'Store orders in MongoDB' });
    expect(other.attached).toEqual([]);
    expect(other.contradictions[0]!.fence.key).toBe('FENCE-2');
  });

  it('checks a diff against guards', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    const diff = ['diff --git a/src/checkout/pay.ts b/src/checkout/pay.ts', '--- a/src/checkout/pay.ts', '+++ b/src/checkout/pay.ts', '@@ -1 +1 @@', '-  return withRetry(call)', '+  return call()'].join('\n');
    const report = await service.checkDiff(diff);
    expect(report.blocked).toBe(true);
  });

  it('explains a file from its commit messages', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u', { kind: 'incident', issueKey: 'INC-231' });
    const asked: string[][] = [];
    const trail = await service.explain(
      'src/checkout/pay.ts',
      [{ hash: 'abc1234def', message: 'INC-231 retry payments', date: '2026-03-03' }],
      async (keys) => {
        asked.push(keys);
        return [{ key: 'INC-231', summary: 'Orders dropped', issueType: 'Incident', priority: 'Highest', statusCategory: 'done' }];
      },
    );
    expect(asked).toEqual([['INC-231']]);
    expect(trail.entries[0]).toMatchObject({ kind: 'fence', key: 'FENCE-1' });
  });

  it('explains a file from the fences that guard it, even with no keys in its commits', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await service.create({ ...retryInput, title: 'Elsewhere', guards: [{ type: 'path', glob: 'ops/**', mode: 'warn' }] }, 'u');
    const trail = await service.explain('src/checkout/payment.ts', [{ hash: 'abc1234', message: 'Checkout with payment retry', date: '2026-12-19' }], async () => {
      throw new Error('should not be called');
    });
    expect(trail.entries.map((e) => e.key)).toEqual(['FENCE-1']);
    expect(trail.entries[0]!.why).toContain('Guards removing `withRetry` in src/checkout/payment.ts');
    expect(trail.risk).toBe('high');
    expect(trail.headline).toContain('Guarded by FENCE-1');
  });

  it('does not treat a work item key or a phrase as a file', async () => {
    const { service } = setup();
    await service.create({ ...retryInput, guards: [{ type: 'path', glob: '**', mode: 'warn' }] }, 'u');
    for (const subject of ['SHOP-12', 'the retry loop']) {
      expect((await service.explain(subject, [], async () => [])).entries).toEqual([]);
    }
  });

  it('deletes sample fences with their history, and restarts keys once none are left', async () => {
    const { service } = setup();
    const a = await service.create(retryInput, 'u');
    const b = await service.create({ ...retryInput, title: 'Second' }, 'u');
    expect(await service.deleteSample([a.key, 'FENCE-99'])).toEqual([a.key]);
    expect((await service.list()).map((f) => f.key)).toEqual([b.key]);
    await service.deleteSample([b.key]);
    expect(await service.list()).toEqual([]);
    expect((await service.create(retryInput, 'u')).key).toBe('FENCE-1');
  });

  it('skips the issue lookup when commits mention no keys', async () => {
    const { service } = setup();
    const trail = await service.explain('x', [{ hash: 'h', message: 'tidy', date: 'd' }], async () => {
      throw new Error('should not be called');
    });
    expect(trail.entries).toEqual([]);
  });

  it('produces the weather and a repository export', async () => {
    const { service } = setup();
    await service.create(retryInput, 'u');
    await service.create({ ...retryInput, title: 'No guards', guards: [] }, 'u');
    await service.create({ ...retryInput, title: 'Other repo', scope: { repositories: ['acme/web'] } }, 'u');
    expect((await service.weather()).standing).toBe(3);
    const file = await service.exportForRepository('acme/checkout');
    expect(file.version).toBe(1);
    expect(file.fences.map((f) => f.key)).toEqual(['FENCE-1']);
  });
});
