import { describe, expect, it } from 'vitest';
import { GENESIS, canonicalJson, createEvent, verifyChain } from '../src/core/audit';

function chain(n: number) {
  const events = [];
  let prev = GENESIS;
  for (let i = 0; i < n; i++) {
    const e = createEvent({ id: `e${i}`, fenceId: 'f1', type: 'evaluated', at: `2026-12-1${i}T00:00:00Z`, data: { i } }, prev);
    events.push(e);
    prev = e.hash;
  }
  return events;
}

describe('canonicalJson', () => {
  it('sorts keys and drops undefined values', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[2,{"y":2,"z":1}]},"b":1}');
  });
});

describe('audit chain', () => {
  it('verifies an intact chain', () => {
    expect(verifyChain(chain(4))).toEqual({ valid: true });
    expect(verifyChain([])).toEqual({ valid: true });
  });

  it('detects an edited event', () => {
    const events = chain(4);
    events[2] = { ...events[2]!, data: { i: 99 } };
    expect(verifyChain(events)).toEqual({ valid: false, brokenAt: 2 });
  });

  it('detects a deleted event', () => {
    const events = chain(4);
    events.splice(1, 1);
    expect(verifyChain(events)).toEqual({ valid: false, brokenAt: 1 });
  });

  it('produces stable hashes for the same content', () => {
    expect(chain(2)[1]!.hash).toBe(chain(2)[1]!.hash);
  });

  it('generates ids and timestamps when not given', () => {
    const e = createEvent({ fenceId: 'f', type: 'created' }, GENESIS);
    expect(e.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(e.at)).not.toBeNaN();
  });
});
