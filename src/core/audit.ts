import { createHash, randomUUID } from 'node:crypto';
import type { FenceEvent, FenceEventType } from './types';

/**
 * Hash-chained audit trail. Each event's hash covers its content and the
 * previous event's hash, so editing or deleting a past event breaks the chain.
 * This gives regulated teams tamper-evidence without leaving Atlassian.
 */

export const GENESIS = '0'.repeat(64);

/** JSON with object keys sorted, so the same content always hashes the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

type Unhashed = Omit<FenceEvent, 'hash' | 'prevHash'>;

export function hashEvent(event: Unhashed, prevHash: string): string {
  const { id, fenceId, type, actorAccountId, at, data } = event;
  return createHash('sha256')
    .update(prevHash)
    .update(canonicalJson({ id, fenceId, type, actorAccountId, at, data }))
    .digest('hex');
}

export function createEvent(
  input: { fenceId: string; type: FenceEventType; actorAccountId?: string; data?: Record<string, unknown>; at?: string; id?: string },
  prevHash: string,
): FenceEvent {
  const base: Unhashed = {
    id: input.id ?? randomUUID(),
    fenceId: input.fenceId,
    type: input.type,
    actorAccountId: input.actorAccountId,
    at: input.at ?? new Date().toISOString(),
    data: input.data ?? {},
  };
  return { ...base, prevHash, hash: hashEvent(base, prevHash) };
}

export interface ChainCheck {
  valid: boolean;
  /** Index of the first event that does not verify. */
  brokenAt?: number;
}

/** Verifies a chain in order. An empty chain is valid. */
export function verifyChain(events: FenceEvent[]): ChainCheck {
  let prev = GENESIS;
  for (let i = 0; i < events.length; i++) {
    const e = events[i]!;
    if (e.prevHash !== prev || hashEvent(e, prev) !== e.hash) return { valid: false, brokenAt: i };
    prev = e.hash;
  }
  return { valid: true };
}
