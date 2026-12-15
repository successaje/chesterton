import { kvs } from '@forge/kvs';
import { FenceService } from '../app/service';
import { SqlFenceRepository } from '../storage/sql';

/** Per-installation settings, stored in Forge KVS. */
export interface Settings {
  /** Comment on a new work item when it looks like it goes against a fence. */
  commentOnContradiction: boolean;
  /** Comment on linked work items when a fence changes status. */
  commentOnStatusChange: boolean;
  /** Minimum match score (0..1) for a contradiction comment. */
  contradictionThreshold: number;
}

export const DEFAULT_SETTINGS: Settings = {
  commentOnContradiction: true,
  commentOnStatusChange: true,
  contradictionThreshold: 0.6,
};

const SETTINGS_KEY = 'settings:v1';

export async function getSettings(): Promise<Settings> {
  const stored = (await kvs.get(SETTINGS_KEY)) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  next.contradictionThreshold = Math.min(1, Math.max(0.3, Number(next.contradictionThreshold) || DEFAULT_SETTINGS.contradictionThreshold));
  await kvs.set(SETTINGS_KEY, next);
  return next;
}

let service: FenceService | undefined;

/** One service per warm Forge invocation. */
export function getService(): FenceService {
  service ??= new FenceService(new SqlFenceRepository());
  return service;
}
