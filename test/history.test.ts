import { describe, expect, it } from 'vitest';
import {
  buildReasonTrail,
  extractIssueKeys,
  findReversals,
  isDecision,
  isIncident,
  type CommitInfo,
  type IssueInfo,
} from '../src/core/history';
import { fence } from './helpers';

const commits: CommitInfo[] = [
  { hash: 'a1b2c3d4e5', message: 'SHOP-88 Add payment client', date: '2025-11-01' },
  { hash: 'b2c3d4e5f6', message: 'INC-231: retry payment calls 3x with backoff\n\nProvider times out under load.', date: '2026-03-03' },
  { hash: 'c3d4e5f6a7', message: 'Remove retry loop, provider is stable now (SHOP-140)', date: '2026-06-10' },
  { hash: 'd4e5f6a7b8', message: 'Revert "Remove retry loop, provider is stable now (SHOP-140)"', date: '2026-06-11' },
  { hash: 'e5f6a7b8c9', message: 'INC-231 tune backoff', date: '2026-06-12' },
];

const issues: IssueInfo[] = [
  { key: 'SHOP-88', summary: 'Payment client', issueType: 'Story', statusCategory: 'done' },
  { key: 'INC-231', summary: 'Checkout dropped 4% of orders', issueType: 'Incident', priority: 'Highest', statusCategory: 'done' },
  { key: 'SHOP-140', summary: 'Simplify payment client', issueType: 'Task', statusCategory: 'done' },
];

describe('extractIssueKeys', () => {
  it('finds unique keys in order', () => {
    expect(extractIssueKeys('INC-231 and SHOP-88, again INC-231; not abc-1 or X-1')).toEqual(['INC-231', 'SHOP-88']);
  });
});

describe('classification', () => {
  it('recognises incidents by type, label or high-priority bug', () => {
    expect(isIncident(issues[1]!)).toBe(true);
    expect(isIncident({ ...issues[0]!, labels: ['postmortem'] })).toBe(true);
    expect(isIncident({ ...issues[0]!, issueType: 'Bug', priority: 'Highest' })).toBe(true);
    expect(isIncident({ ...issues[0]!, issueType: 'Bug', priority: 'Low' })).toBe(false);
  });
  it('recognises decisions', () => {
    expect(isDecision({ ...issues[0]!, issueType: 'Decision' })).toBe(true);
    expect(isDecision({ ...issues[0]!, labels: ['ADR'] })).toBe(true);
    expect(isDecision(issues[0]!)).toBe(false);
  });
});

describe('findReversals', () => {
  it('finds a reverted removal', () => {
    expect(findReversals(commits)).toEqual([
      {
        revertCommit: 'd4e5f6a7b8',
        revertedSubject: 'Remove retry loop, provider is stable now (SHOP-140)',
        date: '2026-06-11',
      },
    ]);
  });
  it('ignores reverts of non-removals and reverts of reverts', () => {
    expect(
      findReversals([
        { hash: '1', message: 'Revert "Add dark mode"', date: 'd' },
        { hash: '2', message: 'Revert "Revert "Remove retry""', date: 'd' },
      ]),
    ).toEqual([]);
  });
});

describe('buildReasonTrail', () => {
  it('ranks the incident first and warns about the earlier removal', () => {
    const trail = buildReasonTrail({ subject: 'src/checkout/payment-client.ts', commits, issues, fences: [] });
    expect(trail.entries.map((e) => [e.kind, e.key])).toEqual([
      ['incident', 'INC-231'],
      ['work', 'SHOP-140'],
      ['work', 'SHOP-88'],
    ]);
    expect(trail.entries[0]!.commits).toEqual(['b2c3d4e', 'e5f6a7b']);
    expect(trail.entries[0]!.why).toBe('Change made in response to a Highest incident');
    expect(trail.risk).toBe('high');
    expect(trail.headline).toBe(
      'Exists because of INC-231: Checkout dropped 4% of orders. It was removed once before and had to be put back.',
    );
  });

  it('puts a live fence above everything', () => {
    const f = fence({ key: 'FENCE-1', title: 'Keep the checkout retry loop', linkedIssues: ['INC-231'] });
    const trail = buildReasonTrail({ subject: 'x', commits, issues, fences: [f] });
    expect(trail.entries[0]).toMatchObject({ kind: 'fence', key: 'FENCE-1', commits: ['b2c3d4e', 'e5f6a7b'] });
    expect(trail.headline.startsWith('Guarded by FENCE-1: Keep the checkout retry loop.')).toBe(true);
  });

  it('ranks a safe-to-remove fence below incidents', () => {
    const f = fence({ key: 'FENCE-1', status: 'safe_to_remove' });
    const trail = buildReasonTrail({ subject: 'x', commits, issues, fences: [f] });
    expect(trail.entries[0]!.kind).toBe('incident');
    expect(trail.entries.find((e) => e.kind === 'fence')!.why).toMatch(/^Fence is safe to remove/);
  });

  it('skips retired fences and unknown keys', () => {
    const trail = buildReasonTrail({
      subject: 'x',
      commits: [{ hash: 'f', message: 'ZZZ-1 unrelated', date: 'd' }],
      issues: [],
      fences: [fence({ status: 'retired' })],
    });
    expect(trail.entries).toEqual([]);
    expect(trail.risk).toBe('low');
    expect(trail.headline).toBe('Shaped by 1 change.');
  });

  it('marks decisions as medium risk', () => {
    const trail = buildReasonTrail({
      subject: 'x',
      commits: [{ hash: 'f', message: 'ARCH-2 use REST', date: 'd' }],
      issues: [{ key: 'ARCH-2', summary: 'REST for mobile', issueType: 'Decision', statusCategory: 'done' }],
      fences: [],
    });
    expect(trail.risk).toBe('medium');
    expect(trail.headline).toBe('Follows decision ARCH-2: REST for mobile.');
  });

  it('handles no history', () => {
    expect(buildReasonTrail({ subject: 'README.md', commits: [], issues: [], fences: [] }).headline).toBe(
      'No history found for README.md',
    );
  });
});
