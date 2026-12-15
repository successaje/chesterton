import { describe, expect, it } from 'vitest';
import { parseGitLog } from '../src/core/gitlog';

describe('parseGitLog', () => {
  it('reads the default git log format', () => {
    const text = `commit b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1
Author: Ada Lovelace <ada@example.com>
Date:   Tue Mar 3 10:12:00 2026 +0000

    INC-231: retry payment calls 3x with backoff

    Provider times out under load.

commit a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0
Author: Grace Hopper <grace@example.com>
Date:   Sat Nov 1 09:00:00 2025 +0000

    SHOP-88 Add payment client
`;
    expect(parseGitLog(text)).toEqual([
      { hash: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1', author: 'Ada Lovelace', date: '2026-03-03', message: 'INC-231: retry payment calls 3x with backoff\n\nProvider times out under load.' },
      { hash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0', author: 'Grace Hopper', date: '2025-11-01', message: 'SHOP-88 Add payment client' },
    ]);
  });

  it('reads one commit per line with a date', () => {
    expect(parseGitLog('b2c3d4e\t2026-03-03\tINC-231 retry\nc3d4e5f 2026-06-10 Remove retry loop')).toEqual([
      { hash: 'b2c3d4e', date: '2026-03-03', message: 'INC-231 retry' },
      { hash: 'c3d4e5f', date: '2026-06-10', message: 'Remove retry loop' },
    ]);
  });

  it('reads --oneline output and skips junk', () => {
    expect(parseGitLog('d4e5f6a Revert "Remove retry loop"\nnot a commit\n')).toEqual([
      { hash: 'd4e5f6a', date: '', message: 'Revert "Remove retry loop"' },
    ]);
  });

  it('returns nothing for empty input', () => {
    expect(parseGitLog('  \n ')).toEqual([]);
  });
});
