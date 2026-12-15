import type { GuardReport } from './guards';
import type { Fence, FenceStatus, GuardRule } from './types';

/**
 * Fences as code: `.chesterton/fences.json`, exported from Jira and committed
 * to the repository. The Bitbucket merge check and offline tools read it, so
 * the reason for a guard travels with the code it protects.
 */
export interface RepoFencesFile {
  version: 1;
  exportedAt: string;
  fences: RepoFence[];
}

export type RepoFence = Pick<Fence, 'key' | 'title' | 'statement' | 'rationale' | 'status' | 'guards'> & {
  scope: { repositories?: string[] };
};

export const FENCES_FILE_PATH = '.chesterton/fences.json';

const STATUSES: FenceStatus[] = ['standing', 'under_review', 'safe_to_remove', 'superseded', 'retired'];
const MODES = ['warn', 'block'];

export type ParseResult = { ok: true; fences: Fence[] } | { ok: false; error: string };

/** Parses and validates the file. Never throws: a broken file must not crash a merge check. */
export function parseFencesFile(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: `${FENCES_FILE_PATH} is not valid JSON` };
  }
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.fences)) {
    return { ok: false, error: `${FENCES_FILE_PATH} must have "version": 1 and a "fences" list` };
  }
  const fences: Fence[] = [];
  for (const [i, raw] of data.fences.entries()) {
    const where = `fences[${i}]`;
    if (!isObject(raw) || typeof raw.key !== 'string' || typeof raw.title !== 'string') {
      return { ok: false, error: `${where} needs a key and a title` };
    }
    const status = STATUSES.includes(raw.status as FenceStatus) ? (raw.status as FenceStatus) : 'standing';
    const guards = Array.isArray(raw.guards) ? raw.guards.filter(isGuard) : [];
    const scope = isObject(raw.scope) && Array.isArray(raw.scope.repositories) ? { repositories: raw.scope.repositories.filter((r): r is string => typeof r === 'string') } : {};
    fences.push({
      id: raw.key,
      key: raw.key,
      title: raw.title,
      statement: typeof raw.statement === 'string' ? raw.statement : '',
      rationale: typeof raw.rationale === 'string' ? raw.rationale : '',
      status,
      guards,
      scope,
      rejectedAlternatives: [],
      ownerAccountId: '',
      origin: { kind: 'manual' },
      assumptions: [],
      linkedIssues: [],
      createdAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
      updatedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    });
  }
  return { ok: true, fences };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isGuard(v: unknown): v is GuardRule {
  if (!isObject(v) || !MODES.includes(v.mode as string)) return false;
  switch (v.type) {
    case 'path':
      return typeof v.glob === 'string';
    case 'dependency':
      return typeof v.name === 'string';
    case 'removal':
    case 'addition':
      return typeof v.pattern === 'string' && (v.glob === undefined || typeof v.glob === 'string');
    default:
      return false;
  }
}

/**
 * Reads overrides from a pull request description, one per line:
 *
 *     chesterton-override: FENCE-3 Only the sandbox provider is affected
 *
 * An override turns a block into a warning and keeps the reason on record.
 * A reason is required: "chesterton-override: FENCE-3" alone is ignored.
 */
export function parseOverrides(text: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of (text ?? '').split(/\r?\n/)) {
    const m = /^\s*[-*]?\s*chesterton-override:\s*(FENCE-\d+)\s*[:\-–—]?\s*(.+?)\s*$/i.exec(line);
    if (m && m[2]!.length >= 3) out.set(m[1]!.toUpperCase(), m[2]!);
  }
  return out;
}

export interface MergeVerdict {
  success: boolean;
  message: string;
  overridden: string[];
}

/** Turns a guard report into a merge check result, applying overrides. */
export function mergeVerdict(report: GuardReport, overrides: Map<string, string> = new Map()): MergeVerdict {
  const overridden = new Set<string>();
  const hits = report.hits.map((h) => {
    if (h.mode === 'block' && overrides.has(h.fence.key)) {
      overridden.add(h.fence.key);
      return { ...h, mode: 'warn' as const };
    }
    return h;
  });
  const blocking = [...new Set(hits.filter((h) => h.mode === 'block').map((h) => h.fence.key))];
  const warning = [...new Set(hits.filter((h) => h.mode === 'warn').map((h) => h.fence.key))];

  if (hits.length === 0) return { success: true, message: 'Chesterton: no fences touched.', overridden: [] };

  if (blocking.length > 0) {
    const first = hits.find((h) => h.mode === 'block')!;
    const why = first.fence.rationale ? ` Why it exists: ${first.fence.rationale}` : '';
    return {
      success: false,
      message: truncate(
        `Chesterton: ${first.message}.${why} To go ahead, ask the owner or add "chesterton-override: ${first.fence.key} <reason>" to the description.${blocking.length > 1 ? ` Also blocked by ${blocking.slice(1).join(', ')}.` : ''}`,
      ),
      overridden: [...overridden],
    };
  }

  const parts: string[] = [...overridden].map((k) => `${k} overridden (${overrides.get(k)})`);
  const plainWarnings = warning.filter((k) => !overridden.has(k));
  if (plainWarnings.length) parts.push(`touches ${plainWarnings.join(', ')}; read why before merging`);
  if (parts.length === 0) parts.push('only touches fences that are safe to remove');
  return { success: true, message: truncate(`Chesterton: ${parts.join('. ')}.`), overridden: [...overridden] };
}

function truncate(s: string, max = 480): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
