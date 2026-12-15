import type { FactProvider } from '../src/core/checks';
import type { Assumption, Fence } from '../src/core/types';

export interface FakeFacts {
  now?: string;
  issues?: Record<string, 'new' | 'indeterminate' | 'done'>;
  counts?: Record<string, number>;
  users?: Record<string, boolean>;
  graph?: Record<string, number>;
  fail?: boolean;
}

/** A FactProvider backed by plain objects. Unknown keys behave like missing data. */
export function fakeFacts(f: FakeFacts = {}): FactProvider {
  const guard = () => {
    if (f.fail) throw new Error('network down');
  };
  return {
    now: () => new Date(f.now ?? '2026-12-15T09:00:00.000Z'),
    countIssues: async (jql) => {
      guard();
      return f.counts?.[jql] ?? 0;
    },
    getIssueStatusCategory: async (key) => {
      guard();
      return f.issues?.[key] ?? null;
    },
    isUserActive: async (id) => {
      guard();
      return id in (f.users ?? {}) ? f.users![id]! : null;
    },
    graphRowCount: async (query) => {
      guard();
      return f.graph?.[query] ?? 0;
    },
  };
}

export function assumption(partial: Partial<Assumption> & Pick<Assumption, 'id'>): Assumption {
  return { text: partial.id, tier: 'auto', role: 'condition', ...partial };
}

export function fence(partial: Partial<Fence> = {}): Fence {
  return {
    id: 'f1',
    key: 'FENCE-1',
    title: 'Keep the checkout retry loop',
    statement: 'The checkout client retries payment calls three times with backoff.',
    rationale: 'INC-231: a single failed call to the payment provider dropped 4% of orders.',
    rejectedAlternatives: [],
    status: 'standing',
    ownerAccountId: 'u-lead',
    origin: { kind: 'incident', issueKey: 'INC-231' },
    scope: {},
    guards: [],
    assumptions: [],
    linkedIssues: [],
    createdAt: '2026-03-03T10:00:00.000Z',
    updatedAt: '2026-03-03T10:00:00.000Z',
    ...partial,
  };
}
