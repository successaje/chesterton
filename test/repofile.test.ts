import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff } from '../src/core/diff';
import { checkGuards } from '../src/core/guards';
import { mergeVerdict, parseFencesFile, parseOverrides } from '../src/core/repofile';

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
