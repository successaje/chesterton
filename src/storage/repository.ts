import { GENESIS, createEvent } from '../core/audit';
import type { Fence, FenceEvent, FenceEventType, FenceStatus } from '../core/types';

/**
 * Persistence boundary. The Forge app uses {@link SqlFenceRepository}
 * (Forge SQL); tests and local scripts use {@link InMemoryFenceRepository}.
 * The service layer only ever sees this interface.
 */
export interface FenceRepository {
  /** Allocates the next human-friendly key, e.g. "FENCE-12". */
  nextKey(): Promise<string>;
  list(filter?: { statuses?: FenceStatus[] }): Promise<Fence[]>;
  /**
   * Saves only if the stored fence still has `base`'s status and updatedAt
   * (every edit changes one of them). Atomic. Returns false on conflict.
   */
  saveIfCurrent(fence: Fence, base: Pick<Fence, 'status' | 'updatedAt'>): Promise<boolean>;
  get(id: string): Promise<Fence | null>;
  getByKey(key: string): Promise<Fence | null>;
  /** Inserts or replaces a fence. */
  save(fence: Fence): Promise<void>;
  /** Appends an event to the fence's hash chain and returns it. */
  appendEvent(input: {
    fenceId: string;
    type: FenceEventType;
    actorAccountId?: string;
    data?: Record<string, unknown>;
    at?: string;
  }): Promise<FenceEvent>;
  /** Events for one fence, oldest first. */
  events(fenceId: string): Promise<FenceEvent[]>;
  /** Most recent events across all fences, newest first. */
  recentEvents(limit: number): Promise<FenceEvent[]>;
  /**
   * Deletes fences and their history. Only for sample data: real fences are
   * retired, never deleted. When no fence is left, keys start again at FENCE-1.
   */
  deleteSample(ids: string[]): Promise<void>;
}

export class InMemoryFenceRepository implements FenceRepository {
  private fences = new Map<string, Fence>();
  private log: FenceEvent[] = [];
  private counter = 0;

  async deleteSample(ids: string[]): Promise<void> {
    for (const id of ids) this.fences.delete(id);
    this.log = this.log.filter((e) => !ids.includes(e.fenceId));
    if (this.fences.size === 0) this.counter = 0;
  }

  async nextKey(): Promise<string> {
    this.counter += 1;
    return `FENCE-${this.counter}`;
  }

  async list(filter: { statuses?: FenceStatus[] } = {}): Promise<Fence[]> {
    const all = [...this.fences.values()];
    const out = filter.statuses ? all.filter((f) => filter.statuses!.includes(f.status)) : all;
    return out.map((f) => structuredClone(f)).sort((a, b) => keyNumber(a.key) - keyNumber(b.key));
  }

  async get(id: string): Promise<Fence | null> {
    const f = this.fences.get(id);
    return f ? structuredClone(f) : null;
  }

  async getByKey(key: string): Promise<Fence | null> {
    const f = [...this.fences.values()].find((x) => x.key.toUpperCase() === key.toUpperCase());
    return f ? structuredClone(f) : null;
  }

  async save(fence: Fence): Promise<void> {
    this.fences.set(fence.id, structuredClone(fence));
  }

  async saveIfCurrent(fence: Fence, base: Pick<Fence, 'status' | 'updatedAt'>): Promise<boolean> {
    // No await between the check and the write, so this is atomic in-process.
    const stored = this.fences.get(fence.id);
    if (!stored || stored.status !== base.status || stored.updatedAt !== base.updatedAt) return false;
    this.fences.set(fence.id, structuredClone(fence));
    return true;
  }

  async appendEvent(input: Parameters<FenceRepository['appendEvent']>[0]): Promise<FenceEvent> {
    const chain = this.log.filter((e) => e.fenceId === input.fenceId);
    const prev = chain.at(-1)?.hash ?? GENESIS;
    const event = createEvent(input, prev);
    this.log.push(event);
    return structuredClone(event);
  }

  async events(fenceId: string): Promise<FenceEvent[]> {
    return this.log.filter((e) => e.fenceId === fenceId).map((e) => structuredClone(e));
  }

  async recentEvents(limit: number): Promise<FenceEvent[]> {
    return this.log.slice(-limit).reverse().map((e) => structuredClone(e));
  }
}

export function keyNumber(key: string): number {
  return Number(/(\d+)$/.exec(key)?.[1] ?? 0);
}
