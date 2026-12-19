import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff } from '../src/core/diff';
import { checkGuards, compilePattern } from '../src/core/guards';
import { fence } from './helpers';

const changes = parseUnifiedDiff(readFileSync(join(__dirname, 'fixtures/retry-removal.diff'), 'utf8'));

const retryFence = fence({
  key: 'FENCE-1',
  title: 'Keep the checkout retry loop',
  guards: [{ type: 'removal', pattern: 'withRetry', glob: 'src/checkout/**', mode: 'block' }],
});
const mongoFence = fence({
  id: 'f2',
  key: 'FENCE-2',
  title: 'Postgres only for order data',
  guards: [{ type: 'dependency', name: 'MongoDB', mode: 'warn' }],
});

describe('checkGuards', () => {
  it('blocks removing a fenced line', () => {
    const report = checkGuards([retryFence], changes);
    expect(report.blocked).toBe(true);
    expect(report.summary).toBe('Blocked by FENCE-1');
    expect(report.hits[0]!.line).toBe('return withRetry(() => provider.charge(order), { attempts: 3, backoffMs: 200 });');
    expect(report.hits[0]!.message).toBe(
      'Removing `withRetry` from src/checkout/payment-client.ts is blocked by FENCE-1 "Keep the checkout retry loop"',
    );
  });

  it('warns on a rejected dependency, case-insensitively', () => {
    const report = checkGuards([mongoFence], changes);
    expect(report.blocked).toBe(false);
    expect(report.summary).toBe('Touches FENCE-2');
    expect(report.hits[0]!.mode).toBe('warn');
  });

  it('matches paths, including the old path of a rename', () => {
    const f = fence({ guards: [{ type: 'path', glob: 'src/a.ts', mode: 'warn' }] });
    expect(checkGuards([f], changes).hits.map((h) => h.file)).toEqual(['src/b.ts']);
  });

  it('matches added lines', () => {
    const f = fence({ guards: [{ type: 'addition', pattern: 'provider\\.charge\\(order\\);$', mode: 'warn' }] });
    expect(checkGuards([f], changes).hits).toHaveLength(1);
  });

  it('does not count a moved line as removed', () => {
    const moved = parseUnifiedDiff(
      ['diff --git a/x.ts b/x.ts', '--- a/x.ts', '+++ b/x.ts', '@@ -1,2 +1,2 @@', '-withRetry(a)', '+  withRetry(a)'].join('\n'),
    );
    const f = fence({ guards: [{ type: 'removal', pattern: 'withRetry', mode: 'block' }] });
    expect(checkGuards([f], moved).hits).toEqual([]);
  });

  it('only warns for a fence that is safe to remove, until its owner takes it down', () => {
    // A work item closed by mistake must not approve deleting an incident fix.
    const report = checkGuards([{ ...retryFence, status: 'safe_to_remove' }], changes);
    expect(report.blocked).toBe(false);
    expect(report.hits[0]!.mode).toBe('warn');
    expect(report.hits[0]!.message).toContain('safe to remove once the owner takes the fence down');
    // Taking it down retires the fence, and then nothing is reported.
    expect(checkGuards([{ ...retryFence, status: 'retired' }], changes).hits).toEqual([]);
  });

  it('ignores retired and superseded fences', () => {
    expect(checkGuards([{ ...retryFence, status: 'retired' }], changes).hits).toEqual([]);
    expect(checkGuards([{ ...retryFence, status: 'superseded' }], changes).hits).toEqual([]);
  });

  it('respects repository scope', () => {
    const scoped = { ...retryFence, scope: { repositories: ['acme/checkout'] } };
    expect(checkGuards([scoped], changes, { repository: 'acme/web' }).hits).toEqual([]);
    expect(checkGuards([scoped], changes, { repository: 'ACME/checkout' }).hits).toHaveLength(1);
  });

  it('reports a clean change', () => {
    expect(checkGuards([], changes)).toEqual({ hits: [], blocked: false, summary: 'No fences touched' });
  });
});

describe('compilePattern', () => {
  it('falls back to a literal match for invalid regular expressions', () => {
    expect(compilePattern('retry(').test('call retry(3)')).toBe(true);
  });
});
