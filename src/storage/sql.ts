import { migrationRunner, sql, type UpdateQueryResponse } from '@forge/sql';
import { GENESIS, createEvent } from '../core/audit';
import type { Fence, FenceEvent, FenceEventType, FenceStatus } from '../core/types';
import type { FenceRepository } from './repository';

/**
 * Forge SQL schema. Migrations are append-only: never edit a shipped one,
 * add a new entry instead. Forge SQL has no foreign keys, so relationships
 * are kept by the service layer.
 */
export const MIGRATIONS: Array<[name: string, ddl: string]> = [
  [
    'v001_create_fences',
    `CREATE TABLE IF NOT EXISTS fences (
      id VARCHAR(64) PRIMARY KEY,
      fence_key VARCHAR(32) NOT NULL,
      key_number INT NOT NULL,
      status VARCHAR(32) NOT NULL,
      doc JSON NOT NULL,
      updated_at VARCHAR(32) NOT NULL,
      UNIQUE KEY uq_fence_key (fence_key),
      KEY ix_status (status)
    )`,
  ],
  [
    'v002_create_fence_events',
    `CREATE TABLE IF NOT EXISTS fence_events (
      id VARCHAR(64) PRIMARY KEY,
      fence_id VARCHAR(64) NOT NULL,
      seq INT NOT NULL,
      type VARCHAR(32) NOT NULL,
      actor VARCHAR(128),
      at VARCHAR(32) NOT NULL,
      data JSON NOT NULL,
      prev_hash CHAR(64) NOT NULL,
      hash CHAR(64) NOT NULL,
      UNIQUE KEY uq_fence_seq (fence_id, seq),
      KEY ix_at (at)
    )`,
  ],
  [
    'v003_create_counters',
    `CREATE TABLE IF NOT EXISTS counters (
      name VARCHAR(32) PRIMARY KEY,
      value INT NOT NULL
    )`,
  ],
];

/** Applies pending migrations. Safe to run repeatedly. */
export async function migrate(): Promise<void> {
  let runner = migrationRunner;
  for (const [name, ddl] of MIGRATIONS) runner = runner.enqueue(name, ddl);
  await runner.run();
}

let migrated = false;

/** Runs migrations once per warm invocation. */
export async function ensureMigrated(): Promise<void> {
  if (migrated) return;
  await migrate();
  migrated = true;
}

type Row = Record<string, unknown>;

function parseJson<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

function toEvent(row: Row): FenceEvent {
  return {
    id: String(row.id),
    fenceId: String(row.fence_id),
    type: row.type as FenceEventType,
    actorAccountId: row.actor ? String(row.actor) : undefined,
    at: String(row.at),
    data: parseJson<Record<string, unknown>>(row.data),
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  };
}

const MAX_RETRIES = 5;

export class SqlFenceRepository implements FenceRepository {
  async deleteSample(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const marks = ids.map(() => '?').join(',');
    await sql.prepare(`DELETE FROM fence_events WHERE fence_id IN (${marks})`).bindParams(...ids).execute();
    await sql.prepare(`DELETE FROM fences WHERE id IN (${marks})`).bindParams(...ids).execute();
    const { rows } = await sql.prepare<{ n: number }>('SELECT COUNT(*) AS n FROM fences').execute();
    if (Number(rows[0]?.n ?? 0) === 0) await sql.prepare('UPDATE counters SET value = 0 WHERE name = ?').bindParams('fence').execute();
  }

  async nextKey(): Promise<string> {
    // Optimistic increment: retry if another invocation got there first.
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const { rows } = await sql.prepare<Row>('SELECT value FROM counters WHERE name = ?').bindParams('fence').execute();
      const current = rows[0] ? Number(rows[0].value) : 0;
      const next = current + 1;
      const result = rows[0]
        ? await sql
            .prepare<UpdateQueryResponse>('UPDATE counters SET value = ? WHERE name = ? AND value = ?')
            .bindParams(next, 'fence', current)
            .execute()
        : await sql
            .prepare<UpdateQueryResponse>('INSERT IGNORE INTO counters (name, value) VALUES (?, ?)')
            .bindParams('fence', next)
            .execute();
      if (result.rows.affectedRows > 0) return `FENCE-${next}`;
    }
    throw new Error('Could not allocate a fence key, please retry');
  }

  async list(filter: { statuses?: FenceStatus[] } = {}): Promise<Fence[]> {
    const statuses = filter.statuses ?? [];
    const query = statuses.length
      ? sql.prepare<Row>(`SELECT doc FROM fences WHERE status IN (${statuses.map(() => '?').join(',')}) ORDER BY key_number`).bindParams(...statuses)
      : sql.prepare<Row>('SELECT doc FROM fences ORDER BY key_number');
    const { rows } = await query.execute();
    return rows.map((r) => parseJson<Fence>(r.doc));
  }

  async get(id: string): Promise<Fence | null> {
    const { rows } = await sql.prepare<Row>('SELECT doc FROM fences WHERE id = ?').bindParams(id).execute();
    return rows[0] ? parseJson<Fence>(rows[0].doc) : null;
  }

  async getByKey(key: string): Promise<Fence | null> {
    const { rows } = await sql.prepare<Row>('SELECT doc FROM fences WHERE fence_key = ?').bindParams(key.toUpperCase()).execute();
    return rows[0] ? parseJson<Fence>(rows[0].doc) : null;
  }

  async saveIfCurrent(fence: Fence, base: Pick<Fence, 'status' | 'updatedAt'>): Promise<boolean> {
    const result = await sql
      .prepare<UpdateQueryResponse>('UPDATE fences SET status = ?, doc = ?, updated_at = ? WHERE id = ? AND status = ? AND updated_at = ?')
      .bindParams(fence.status, JSON.stringify(fence), fence.updatedAt, fence.id, base.status, base.updatedAt)
      .execute();
    return result.rows.affectedRows > 0;
  }

  async save(fence: Fence): Promise<void> {
    await sql
      .prepare(
        `INSERT INTO fences (id, fence_key, key_number, status, doc, updated_at) VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), doc = VALUES(doc), updated_at = VALUES(updated_at)`,
      )
      .bindParams(
        fence.id,
        fence.key,
        Number(/(\d+)$/.exec(fence.key)?.[1] ?? 0),
        fence.status,
        JSON.stringify(fence),
        fence.updatedAt,
      )
      .execute();
  }

  async appendEvent(input: Parameters<FenceRepository['appendEvent']>[0]): Promise<FenceEvent> {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      const { rows } = await sql
        .prepare<Row>('SELECT seq, hash FROM fence_events WHERE fence_id = ? ORDER BY seq DESC LIMIT 1')
        .bindParams(input.fenceId)
        .execute();
      const seq = rows[0] ? Number(rows[0].seq) + 1 : 1;
      const prev = rows[0] ? String(rows[0].hash) : GENESIS;
      const event = createEvent(input, prev);
      try {
        await sql
          .prepare(
            'INSERT INTO fence_events (id, fence_id, seq, type, actor, at, data, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bindParams(event.id, event.fenceId, seq, event.type, event.actorAccountId ?? null, event.at, JSON.stringify(event.data), event.prevHash, event.hash)
          .execute();
        return event;
      } catch (error) {
        // A concurrent append took this sequence number; re-read and chain onto it.
        if (attempt === MAX_RETRIES - 1) throw error;
      }
    }
    throw new Error('Could not record the event, please retry');
  }

  async events(fenceId: string): Promise<FenceEvent[]> {
    const { rows } = await sql.prepare<Row>('SELECT * FROM fence_events WHERE fence_id = ? ORDER BY seq').bindParams(fenceId).execute();
    return rows.map(toEvent);
  }

  async recentEvents(limit: number): Promise<FenceEvent[]> {
    const n = Math.max(1, Math.min(200, Math.floor(limit)));
    const { rows } = await sql.prepare<Row>(`SELECT * FROM fence_events ORDER BY at DESC LIMIT ${n}`).execute();
    return rows.map(toEvent);
  }
}
