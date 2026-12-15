import { describe, expect, it } from 'vitest';
import { runMergeCheck, type BitbucketGet } from '../apps/bitbucket/src/check';

const WS = '{11111111-1111-1111-1111-111111111111}';
const REPO = '{22222222-2222-2222-2222-222222222222}';
const TARGET = 'a1b2c3d4e5f6';
const base = `/repositories/${encodeURIComponent(WS)}/${encodeURIComponent(REPO)}`;

const fencesFile = JSON.stringify({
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
  ],
});

const removeRetry = `diff --git a/src/checkout/pay.ts b/src/checkout/pay.ts
--- a/src/checkout/pay.ts
+++ b/src/checkout/pay.ts
@@ -1,3 +1,2 @@
-  return withRetry(() => provider.charge(order), 3);
+  return provider.charge(order);
`;

function fakeBitbucket(overrides: Partial<Record<string, { status: number; text: string }>> = {}, description = ''): { get: BitbucketGet; calls: string[] } {
  const calls: string[] = [];
  const routes: Record<string, { status: number; text: string }> = {
    [`${base}/pullrequests/7`]: {
      status: 200,
      text: JSON.stringify({ description, source: { commit: { hash: 'ffff0000' } }, destination: { commit: { hash: TARGET }, repository: { full_name: 'acme/checkout' } } }),
    },
    [`${base}/src/${TARGET}/.chesterton/fences.json`]: { status: 200, text: fencesFile },
    [`${base}/pullrequests/7/diff`]: { status: 200, text: removeRetry },
    ...overrides,
  } as Record<string, { status: number; text: string }>;
  return {
    calls,
    get: async (path) => {
      calls.push(path);
      return routes[path] ?? { status: 404, text: 'not found' };
    },
  };
}

const ref = { workspace: WS, repository: REPO, id: 7 };

describe('runMergeCheck', () => {
  it('blocks a pull request that removes a guarded line, explaining why', async () => {
    const { get, calls } = fakeBitbucket();
    const v = await runMergeCheck(ref, get);
    expect(v.success).toBe(false);
    expect(v.message).toContain('FENCE-1');
    expect(v.message).toContain('INC-231');
    // Fences come from the target branch, never the source branch.
    expect(calls).toContain(`${base}/src/${TARGET}/.chesterton/fences.json`);
    expect(calls.some((c) => c.includes('ffff0000'))).toBe(false);
  });

  it('lets it through with an override in the description', async () => {
    const { get } = fakeBitbucket({}, 'Refactor\n\nchesterton-override: FENCE-1 sandbox provider only');
    const v = await runMergeCheck(ref, get);
    expect(v.success).toBe(true);
    expect(v.overridden).toEqual(['FENCE-1']);
  });

  it('passes when the repository has no fences file', async () => {
    const { get } = fakeBitbucket({ [`${base}/src/${TARGET}/.chesterton/fences.json`]: { status: 404, text: '' } });
    const v = await runMergeCheck(ref, get);
    expect(v).toEqual({ success: true, message: 'Chesterton: no .chesterton/fences.json on the target branch, nothing to check.', overridden: [] });
  });

  it('fails closed on a corrupt fences file', async () => {
    const { get } = fakeBitbucket({ [`${base}/src/${TARGET}/.chesterton/fences.json`]: { status: 200, text: '{oops' } });
    const v = await runMergeCheck(ref, get);
    expect(v.success).toBe(false);
    expect(v.message).toContain('not valid JSON');
  });

  it('notes when the pull request edits the fences file itself', async () => {
    const editFile = `diff --git a/.chesterton/fences.json b/.chesterton/fences.json
--- a/.chesterton/fences.json
+++ b/.chesterton/fences.json
@@ -1 +1 @@
-{"version":1}
+{"version":1,"fences":[]}
`;
    const { get } = fakeBitbucket({ [`${base}/pullrequests/7/diff`]: { status: 200, text: editFile } });
    const v = await runMergeCheck(ref, get);
    expect(v.success).toBe(true);
    expect(v.message).toContain('fence changes take effect after it merges');
  });

  it('refuses unsafe input', async () => {
    const { get } = fakeBitbucket();
    await expect(runMergeCheck({ ...ref, id: -1 }, get)).rejects.toThrow('Invalid pull request id');
    const bad = fakeBitbucket({ [`${base}/pullrequests/7`]: { status: 200, text: JSON.stringify({ destination: { commit: { hash: '../../etc' } } }) } });
    await expect(runMergeCheck(ref, bad.get)).rejects.toThrow('no valid target commit');
  });
});
