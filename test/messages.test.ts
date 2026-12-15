import { describe, expect, it } from 'vitest';
import { contradictionComment, statusChangeComment } from '../src/forge/messages';
import { fence } from './helpers';

describe('comments', () => {
  const f = fence({ key: 'FENCE-2', title: 'Postgres only', statement: 'Orders live in Postgres', rationale: 'Transactions' });

  it('explains a contradiction with the decision and the reason', () => {
    const lines = contradictionComment({ fence: f, score: 0.8, reason: 'Mentions "MongoDB", which FENCE-2 considered and rejected', sharedTerms: [], rejectedMention: 'MongoDB' } as never);
    expect(lines[0]).toBe('🚧 Chesterton: this may go against FENCE-2 "Postgres only".');
    expect(lines).toContain('Why: Transactions');
  });

  it('words each status change differently', () => {
    const base = { fence: f, previousStatus: 'standing', changed: true, results: [], explanation: 'INC-1 is done', attention: [] };
    expect(statusChangeComment({ ...base, status: 'safe_to_remove' } as never)[0]).toContain('is safe to remove');
    expect(statusChangeComment({ ...base, status: 'under_review' } as never)[0]).toContain('needs a fresh decision');
    expect(statusChangeComment({ ...base, status: 'standing' } as never)[0]).toContain('is standing again');
  });
});
