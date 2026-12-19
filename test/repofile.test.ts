import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff } from '../src/core/diff';
import { checkGuards } from '../src/core/guards';
import { freshnessNote, mergeVerdict, parseFencesFile, parseOverrides } from '../src/core/repofile';
import { fencesFingerprint } from '../src/app/service';
import { fence } from './helpers';

const file = JSON.stringify({
  version: 1,
  exportedAt: '2026-12-15T00:00:00Z',
  fences: [
    {
      key: 'FENCE-1',
      title: 'Keep the payment retry loop',
      statement: 'Retry payment calls',
      rationale: 'INC-231 dropped 4% of orders',
      status: 'standing',
      guards: [{ type: 'removal', pattern: 'withRetry', glob: 'src/checkout/**', mode: 'block' }],
      scope: {},
    },
    {
      key: 'FENCE-2',
      title: 'Postgres only',
      statement: '',
      rationale: 'Transactions',
      status: 'standing',
      guards: [{ type: 'dependency', name: 'mongodb', mode: 'warn' }, { type: 'bogus' }],
      scope: { repositories: ['acme/checkout'] },
    },
  ],
});

const removeRetry = `diff --git a/src/checkout/pay.ts b/src/checkout/pay.ts
--- a/src/checkout/pay.ts
+++ b/src/checkout/pay.ts
@@ -1,3 +1,2 @@
-  return withRetry(() => provider.charge(order), 3);
+  return provider.charge(order);
`;

describe('parseFencesFile', () => {
  it('reads fences and drops guards it does not understand', () => {
    const r = parseFencesFile(file);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fences.map((f) => f.key)).toEqual(['FENCE-1', 'FENCE-2']);
    expect(r.fences[1]!.guards).toHaveLength(1);
    expect(r.fences[1]!.scope.repositories).toEqual(['acme/checkout']);
  });

  it('reports broken files without throwing', () => {
    expect(parseFencesFile('{nope')).toEqual({ ok: false, error: '.chesterton/fences.json is not valid JSON' });
    expect(parseFencesFile('{"version":2,"fences":[]}').ok).toBe(false);
    expect(parseFencesFile('{"version":1,"fences":[{"title":"x"}]}')).toEqual({ ok: false, error: 'fences[0] needs a key and a title' });
  });
});

describe('parseOverrides', () => {
  it('reads one override per line and requires a reason', () => {
    const o = parseOverrides('Fixes stuff\n\nchesterton-override: fence-1 — sandbox provider only\n- chesterton-override: FENCE-2\n');
    expect([...o]).toEqual([['FENCE-1', 'sandbox provider only']]);
  });
  it('handles a missing description', () => {
    expect(parseOverrides(undefined).size).toBe(0);
  });
});

describe('mergeVerdict', () => {
  const parsed = parseFencesFile(file);
  const fences = parsed.ok ? parsed.fences : [];

  it('blocks with the reason and how to override', () => {
    const v = mergeVerdict(checkGuards(fences, parseUnifiedDiff(removeRetry)));
    expect(v.success).toBe(false);
    expect(v.message).toContain('FENCE-1');
    expect(v.message).toContain('Why it exists: INC-231 dropped 4% of orders');
    expect(v.message).toContain('chesterton-override: FENCE-1 <reason>');
  });

  it('lets an override through as a warning and records it', () => {
    const v = mergeVerdict(checkGuards(fences, parseUnifiedDiff(removeRetry)), parseOverrides('chesterton-override: FENCE-1 sandbox only'));
    expect(v).toEqual({ success: true, message: 'Chesterton: FENCE-1 overridden (sandbox only).', overridden: ['FENCE-1'] });
  });

  it('passes quietly when nothing is touched', () => {
    expect(mergeVerdict(checkGuards(fences, parseUnifiedDiff(''))).message).toBe('Chesterton: no fences touched.');
  });

  it('keeps messages short', () => {
    const long = { ...fences[0]!, rationale: 'x'.repeat(2000) };
    expect(mergeVerdict(checkGuards([long], parseUnifiedDiff(removeRetry))).message.length).toBeLessThanOrEqual(480);
  });
});

describe('fences file freshness', () => {
  const now = new Date('2027-01-20T00:00:00Z');

  it('says nothing for a recent export', () => {
    expect(freshnessNote('2027-01-10T00:00:00Z', now)).toBe('');
  });

  it('says how old the file is once it is two weeks old', () => {
    expect(freshnessNote('2026-12-15T00:00:00Z', now)).toContain('was exported 36 days ago and may be behind Jira');
  });

  it('flags a file with no export date', () => {
    expect(freshnessNote(undefined, now)).toContain('has no export date');
  });

  it('changes the fingerprint when a fence is taken down, and keeps it otherwise', () => {
    const a = fence({ key: 'FENCE-1', status: 'standing', updatedAt: '2026-12-15T00:00:00Z' });
    const b = fence({ key: 'FENCE-2', status: 'standing', updatedAt: '2026-12-16T00:00:00Z' });
    const before = fencesFingerprint([a, b]);
    expect(fencesFingerprint([b, a])).toEqual(before);
    const after = fencesFingerprint([{ ...a, status: 'retired', updatedAt: '2026-12-20T00:00:00Z' }, b]);
    expect(after.fingerprint).not.toBe(before.fingerprint);
    expect(after.fencesUpdatedAt).toBe('2026-12-20T00:00:00Z');
  });

  it('reads the export date and fingerprint from the file', () => {
    const parsed = parseFencesFile(JSON.stringify({ version: 1, exportedAt: '2026-12-15T00:00:00Z', fingerprint: 'abcd1234', fences: [] }));
    expect(parsed).toMatchObject({ ok: true, exportedAt: '2026-12-15T00:00:00Z', fingerprint: 'abcd1234' });
  });
});
