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

describe('technology families', () => {
  // The seeded demo fence rejects only MongoDB; judges will type other databases.
  const onlyMongo = { ...postgres, rejectedAlternatives: ['MongoDB'] };

  it('catches a sibling of a rejected option, and says why', () => {
    const [m] = findContradictions({ title: 'Move user sessions to DynamoDB', project: 'SHOP' }, [onlyMongo]);
    expect(m?.fence.key).toBe('FENCE-7');
    expect(m?.kinMention).toEqual({ mentioned: 'dynamodb', rejected: 'MongoDB', family: 'a document database' });
    expect(m?.reason).toBe('Mentions "dynamodb", a document database like "MongoDB", which FENCE-7 considered and rejected');
    // Strong enough to comment at the default threshold (0.6).
    expect(m!.score).toBeGreaterThanOrEqual(0.6);
  });

  it('catches another API style when GraphQL was rejected', () => {
    const [m] = findContradictions({ title: 'Put a gRPC gateway in front of the orders API' }, [graphql]);
    expect(m?.kinMention?.mentioned).toBe('grpc');
  });

  it('flags a different tool for a job the fence settled, more softly', () => {
    const [m] = findContradictions({ title: 'Cache user sessions in Redis', project: 'SHOP' }, [onlyMongo]);
    expect(m?.sameJob).toEqual({ mentioned: 'redis', chosen: 'postgres', family: 'a key-value store or cache' });
    // Shown in the work item panel, but not loud enough to comment on its own.
    expect(m!.score).toBeLessThan(0.6);
    expect(m!.score).toBeGreaterThanOrEqual(0.34);
  });

  it('does not flag work that uses the technology the fence chose', () => {
    expect(findContradictions({ title: 'Upgrade Postgres to version 17', project: 'SHOP' }, [onlyMongo])).toEqual([]);
  });

  it('does not flag a different tool with nothing else in common', () => {
    expect(findContradictions({ title: 'Try Redis for the marketing site', project: 'SHOP' }, [onlyMongo])).toEqual([]);
  });

  it('still prefers an exact rejected mention', () => {
    const [m] = findContradictions({ title: 'Move sessions to MongoDB', project: 'SHOP' }, [onlyMongo]);
    expect(m?.rejectedMention).toBe('MongoDB');
    expect(m?.kinMention).toBeUndefined();
  });
});
