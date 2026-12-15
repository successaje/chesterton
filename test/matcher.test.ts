import { describe, expect, it } from 'vitest';
import { findContradictions, stem, terms } from '../src/core/matcher';
import { fence } from './helpers';

const postgres = fence({
  id: 'f-db',
  key: 'FENCE-7',
  title: 'Postgres is the only database for order data',
  statement: 'Order and session data lives in Postgres. No document stores in the checkout path.',
  rejectedAlternatives: ['MongoDB', 'DynamoDB'],
  scope: { projects: ['SHOP'] },
});
const retry = fence({
  id: 'f-retry',
  key: 'FENCE-1',
  title: 'Keep the checkout payment retry loop',
  statement: 'Payment calls from checkout retry three times with exponential backoff.',
});
const graphql = fence({
  id: 'f-gql',
  key: 'FENCE-3',
  title: 'REST for the mobile API',
  statement: 'The mobile API stays REST while we have fewer than five mobile clients.',
  rejectedAlternatives: ['GraphQL'],
  status: 'under_review',
});

describe('terms', () => {
  it('drops stopwords, punctuation and numbers, and stems', () => {
    expect(terms('We should migrate the `sessions` to MongoDB in 2027!')).toEqual(['migr', 'session', 'mongodb']);
  });
  it('stems common suffixes', () => {
    expect(stem('migrations')).toBe('migr');
    expect(stem('migrate')).toBe(stem('migrating'));
    expect(stem('retries')).toBe('retry');
    expect(stem('api')).toBe('api');
  });
});

describe('findContradictions', () => {
  const all = [postgres, retry, graphql];

  it('flags work that names a rejected alternative', () => {
    const [m] = findContradictions({ title: 'Move user sessions to MongoDB', project: 'SHOP' }, all);
    expect(m!.fence.key).toBe('FENCE-7');
    expect(m!.rejectedMention).toBe('MongoDB');
    expect(m!.reason).toBe('Mentions "MongoDB", which FENCE-7 considered and rejected');
    expect(m!.score).toBeGreaterThanOrEqual(0.6);
  });

  it('flags work that overlaps strongly with a fence', () => {
    const [m] = findContradictions(
      { title: 'Remove payment retry from checkout', description: 'The retry loop slows the checkout page.' },
      all,
    );
    expect(m!.fence.key).toBe('FENCE-1');
    expect(m!.sharedTerms).toEqual(expect.arrayContaining(['retry', 'checkout']));
  });

  it('includes fences under review', () => {
    expect(findContradictions({ title: 'Adopt GraphQL for the mobile app' }, all)[0]!.fence.key).toBe('FENCE-3');
  });

  it('ignores a single shared word', () => {
    expect(findContradictions({ title: 'Checkout button colour' }, all)).toEqual([]);
  });

  it('respects project scope', () => {
    expect(findContradictions({ title: 'Try MongoDB for analytics', project: 'DATA' }, [postgres])).toEqual([]);
  });

  it('respects component scope', () => {
    const scoped = { ...postgres, scope: { components: ['orders'] } };
    expect(findContradictions({ title: 'MongoDB for search', components: ['search'] }, [scoped])).toEqual([]);
    expect(findContradictions({ title: 'MongoDB for orders', components: ['Orders'] }, [scoped])).toHaveLength(1);
  });

  it('skips fences that are no longer in force', () => {
    expect(findContradictions({ title: 'Move sessions to MongoDB' }, [{ ...postgres, status: 'retired' }])).toEqual([]);
  });

  it('returns nothing for empty text', () => {
    expect(findContradictions({ title: '  ' }, all)).toEqual([]);
  });

  it('honours the limit', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ ...postgres, id: `p${i}`, key: `FENCE-${i}`, scope: {} }));
    expect(findContradictions({ title: 'MongoDB' }, many, { limit: 3 })).toHaveLength(3);
  });
});
