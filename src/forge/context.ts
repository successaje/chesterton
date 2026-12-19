import { kvs } from '@forge/kvs';
import { FenceService } from '../app/service';
import { addComment } from '../adapters/jira';
import type { FenceEvaluation } from '../core/status';
import { SqlFenceRepository } from '../storage/sql';
import { statusChangeComment } from './messages';

/** Per-installation settings, stored in Forge KVS. */
export interface Settings {
  /** Comment on a new work item when it looks like it goes against a fence. */
  commentOnContradiction: boolean;
  /** Comment on linked work items when a fence changes status. */
  commentOnStatusChange: boolean;
  /** Minimum match score (0..1) for a contradiction comment. */
  contradictionThreshold: number;
  /** Offer a draft fence when an incident closes with a linked fix. */
  suggestFromIncidents: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  commentOnContradiction: true,
  commentOnStatusChange: true,
  contradictionThreshold: 0.6,
  suggestFromIncidents: true,
};

const SETTINGS_KEY = 'settings:v1';

export async function getSettings(): Promise<Settings> {
  const stored = (await kvs.get(SETTINGS_KEY)) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  // Only known settings, with the type each one has by default.
  const clean: Partial<Record<keyof Settings, unknown>> = {};
  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof Settings>) {
    if (key in patch && typeof patch[key] === typeof DEFAULT_SETTINGS[key]) clean[key] = patch[key];
  }
  const next = { ...(await getSettings()), ...(clean as Partial<Settings>) };
  next.contradictionThreshold = Math.min(1, Math.max(0.3, Number(next.contradictionThreshold) || DEFAULT_SETTINGS.contradictionThreshold));
  await kvs.set(SETTINGS_KEY, next);
  return next;
}

let service: FenceService | undefined;

/** One service per warm Forge invocation. */
export function getService(): FenceService {
  service ??= new FenceService(new SqlFenceRepository(), undefined, undefined, notifyLinked);
  return service;
}

/**
 * Comments on linked work when a fence changes status. The service calls this
 * once per saved change, whatever caused it (nightly, a Jira event, a person),
 * and only for the invocation that won the save, so comments are never doubled.
 */
async function notifyLinked(result: FenceEvaluation): Promise<void> {
  if (!(await getSettings()).commentOnStatusChange) return;
  for (const key of result.fence.linkedIssues.slice(0, 10)) {
    await addComment(key, statusChangeComment(result)).catch((e: unknown) => console.warn(`Could not comment on ${key}`, e));
  }
}
