import { describe, expect, it, vi } from 'vitest';
import { FenceService } from '../src/app/service';
import type { FactProvider } from '../src/core/checks';
import type { FenceInput } from '../src/core/validate';
import { InMemoryFenceRepository } from '../src/storage/repository';
import { fakeFacts } from './helpers';

const input: FenceInput = {
  title: 'Keep the 2am export',
  statement: 'The export keeps running',
  rationale: 'OPS-77: finance imports it',
  assumptions: [{ text: 'OPS-77 is open', tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'OPS-77', expect: 'open' } }],
};

function setup() {
  const repo = new InMemoryFenceRepository();
  const onStatusChange = vi.fn(async () => undefined);
  let ids = 0;
  const service = new FenceService(repo, () => new Date('2026-12-15T09:00:00Z'), () => `id-${++ids}`, onStatusChange);
  return { repo, service, onStatusChange };
}

describe('evaluation under concurrency', () => {
  it('does not overwrite a fence that was retired while checks ran', async () => {
    const { service, onStatusChange } = setup();
    const fence = await service.create(input, 'acc-1', { kind: 'manual' });
    await service.evaluate(fence.id, fakeFacts({ issues: { 'OPS-77': 'indeterminate' } }));

    // A slow check: someone retires the fence before it returns.
    const slow: FactProvider = {
      ...fakeFacts(),
      getIssueStatusCategory: async () => {
        await service.retire(fence.id, 'acc-2', 'Finance moved to the API');
        return 'done';
      },
    };
    const result = await service.evaluate(fence.id, slow);
    expect(result.changed).toBe(false);
    expect((await service.get(fence.id)).status).toBe('retired');
    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('announces a status change once when two evaluations race', async () => {
    const { service, onStatusChange } = setup();
    const fence = await service.create(input, 'acc-1', { kind: 'manual' });
    await service.evaluate(fence.id, fakeFacts({ issues: { 'OPS-77': 'indeterminate' } }));

    const done = fakeFacts({ issues: { 'OPS-77': 'done' } });
    const [a, b] = await Promise.all([service.evaluateAll(done), service.evaluateAll(done)]);
    expect(a.changed.length + b.changed.length).toBe(1);
    expect(onStatusChange).toHaveBeenCalledTimes(1);
    expect((await service.get(fence.id)).status).toBe('safe_to_remove');
    const changes = (await service.history(fence.id)).events.filter((e) => e.type === 'status_changed');
    expect(changes).toHaveLength(1);
  });

  it('still saves a confirmation, which starts from the stored version', async () => {
    const { service } = setup();
    const fence = await service.create(
      { ...input, assumptions: [{ text: 'Finance still reads it', tier: 'manual', role: 'reason', cadenceDays: 30 }] },
      'acc-1',
      { kind: 'manual' },
    );
    const assumptionId = fence.assumptions[0]!.id;
    const r = await service.confirm(fence.id, assumptionId, 'no_longer_true', 'acc-1', fakeFacts());
    expect(r.status).toBe('safe_to_remove');
    expect((await service.get(fence.id)).assumptions[0]!.lastConfirmation?.answer).toBe('no_longer_true');
  });
});
