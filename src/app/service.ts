import { createHash, randomUUID } from 'node:crypto';
import { verifyChain } from '../core/audit';
import type { RepoFencesFile } from '../core/repofile';
import type { FactProvider } from '../core/checks';
import { parseUnifiedDiff } from '../core/diff';
import { checkGuards, guardsForPath, type GuardReport } from '../core/guards';
import { buildReasonTrail, extractIssueKeys, type CommitInfo, type IssueInfo, type ReasonTrail } from '../core/history';
import { findContradictions, type FenceMatch, type WorkText } from '../core/matcher';
import { evaluateFence, type EvaluateOptions, type FenceEvaluation } from '../core/status';
import type { Assumption, Confirmation, Fence, FenceEvent, FenceOrigin, FenceStatus } from '../core/types';
import { normaliseFenceInput, validateFenceInput, type FenceInput, type ValidationError } from '../core/validate';
import { forecast, type Forecast } from '../core/weather';
import type { FenceRepository } from '../storage/repository';

export class ValidationFailed extends Error {
  constructor(public readonly errors: ValidationError[]) {
    super(errors.map((e) => `${e.field}: ${e.message}`).join('; '));
    this.name = 'ValidationFailed';
  }
}

export class NotFound extends Error {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = 'NotFound';
  }
}

/** Looks up Jira work items by key. Implemented by the Jira adapter. */
export type IssueLookup = (keys: string[]) => Promise<IssueInfo[]>;

const LIVE: FenceStatus[] = ['standing', 'under_review', 'safe_to_remove'];

/**
 * Everything Chesterton does, independent of where it is called from: Custom
 * UI resolvers, Jira triggers, the scheduled job, Rovo actions and MCP tools
 * all go through this class.
 */
export class FenceService {
  constructor(
    private readonly repo: FenceRepository,
    private readonly clock: () => Date = () => new Date(),
    private readonly newId: () => string = randomUUID,
    /** Called once, right after a status change is saved, whoever caused it. */
    private readonly onStatusChange?: (result: FenceEvaluation) => Promise<void>,
  ) {}

  // ── Reading ────────────────────────────────────────────────────────────

  list(statuses?: FenceStatus[]): Promise<Fence[]> {
    return this.repo.list(statuses ? { statuses } : undefined);
  }

  async get(idOrKey: string): Promise<Fence> {
    const fence = /^FENCE-\d+$/i.test(idOrKey) ? await this.repo.getByKey(idOrKey) : await this.repo.get(idOrKey);
    if (!fence) throw new NotFound(`Fence ${idOrKey}`);
    return fence;
  }

  async history(idOrKey: string): Promise<{ events: FenceEvent[]; intact: boolean }> {
    const fence = await this.get(idOrKey);
    const events = await this.repo.events(fence.id);
    return { events, intact: verifyChain(events).valid };
  }

  /** Fences attached to a work item, plus any it might contradict. */
  async forIssue(issueKey: string, work: WorkText): Promise<{ attached: Fence[]; contradictions: FenceMatch[] }> {
    const fences = await this.repo.list({ statuses: LIVE });
    const key = issueKey.toUpperCase();
    const attached = fences.filter(
      (f) =>
        f.linkedIssues.includes(key) ||
        (f.origin.kind === 'incident' && f.origin.issueKey === key) ||
        (f.origin.kind === 'decision' && f.origin.issueKey === key),
    );
    const attachedIds = new Set(attached.map((f) => f.id));
    const contradictions = findContradictions(
      work,
      fences.filter((f) => !attachedIds.has(f.id)),
    );
    return { attached, contradictions };
  }

  // ── Writing ────────────────────────────────────────────────────────────

  async create(input: FenceInput, actorAccountId: string, origin: FenceOrigin = { kind: 'manual' }): Promise<Fence> {
    const clean = normaliseFenceInput(input);
    const errors = validateFenceInput(clean);
    if (errors.length) throw new ValidationFailed(errors);
    const now = this.clock().toISOString();
    const fence: Fence = {
      id: this.newId(),
      key: await this.repo.nextKey(),
      title: clean.title,
      statement: clean.statement,
      rationale: clean.rationale,
      rejectedAlternatives: clean.rejectedAlternatives ?? [],
      status: 'standing',
      ownerAccountId: clean.ownerAccountId ?? actorAccountId,
      origin,
      scope: clean.scope ?? {},
      guards: clean.guards ?? [],
      assumptions: (clean.assumptions ?? []).map((a) => ({ ...a, id: a.id ?? this.newId() })),
      linkedIssues: clean.linkedIssues ?? [],
      createdAt: now,
      updatedAt: now,
    };
    await this.repo.save(fence);
    await this.repo.appendEvent({ fenceId: fence.id, type: 'created', actorAccountId, at: now, data: { key: fence.key, title: fence.title } });
    return fence;
  }

  async update(idOrKey: string, input: FenceInput, actorAccountId: string): Promise<Fence> {
    const existing = await this.get(idOrKey);
    const clean = normaliseFenceInput(input);
    const errors = validateFenceInput(clean);
    if (errors.length) throw new ValidationFailed(errors);
    const now = this.clock().toISOString();
    const previous = new Map(existing.assumptions.map((a) => [a.id, a]));
    const fence: Fence = {
      ...existing,
      title: clean.title,
      statement: clean.statement,
      rationale: clean.rationale,
      rejectedAlternatives: clean.rejectedAlternatives ?? [],
      ownerAccountId: clean.ownerAccountId ?? existing.ownerAccountId,
      scope: clean.scope ?? {},
      guards: clean.guards ?? [],
      // Keep the last evaluation and confirmation of assumptions that did not change.
      assumptions: (clean.assumptions ?? []).map((a) => {
        const old = a.id ? previous.get(a.id) : undefined;
        const same = old && JSON.stringify({ ...old, lastEvaluation: undefined, lastConfirmation: undefined }) ===
          JSON.stringify({ ...a, id: old.id, lastEvaluation: undefined, lastConfirmation: undefined });
        return {
          ...a,
          id: a.id ?? this.newId(),
          lastEvaluation: same ? old.lastEvaluation : undefined,
          lastConfirmation: a.lastConfirmation ?? (same ? old.lastConfirmation : undefined),
        };
      }),
      linkedIssues: clean.linkedIssues ?? [],
      updatedAt: now,
    };
    await this.repo.save(fence);
    await this.repo.appendEvent({ fenceId: fence.id, type: 'updated', actorAccountId, at: now, data: { title: fence.title } });
    return fence;
  }

  /** Attaches a fence to a work item. Idempotent. */
  async link(idOrKey: string, issueKey: string, actorAccountId: string): Promise<Fence> {
    const fence = await this.get(idOrKey);
    const key = issueKey.toUpperCase();
    if (fence.linkedIssues.includes(key)) return fence;
    const updated = { ...fence, linkedIssues: [...fence.linkedIssues, key], updatedAt: this.clock().toISOString() };
    await this.repo.save(updated);
    await this.repo.appendEvent({ fenceId: fence.id, type: 'updated', actorAccountId, data: { linked: key } });
    return updated;
  }

  /** Records a person's answer to "is this still true?" and re-derives the status. */
  async confirm(
    idOrKey: string,
    assumptionId: string,
    answer: Confirmation['answer'],
    actorAccountId: string,
    facts: FactProvider,
    note?: string,
  ): Promise<FenceEvaluation> {
    const fence = await this.get(idOrKey);
    const target = fence.assumptions.find((a) => a.id === assumptionId);
    if (!target) throw new NotFound(`Assumption ${assumptionId}`);
    if (target.tier === 'auto') {
      throw new ValidationFailed([{ field: 'assumption', message: 'Automatic assumptions are checked by Chesterton, not confirmed' }]);
    }
    const confirmation: Confirmation = { at: this.clock().toISOString(), answer, byAccountId: actorAccountId, note: note?.trim() || undefined };
    const updated: Fence = {
      ...fence,
      assumptions: fence.assumptions.map((a) => (a.id === assumptionId ? { ...a, lastConfirmation: confirmation } : a)),
    };
    await this.repo.appendEvent({
      fenceId: fence.id,
      type: 'confirmed',
      actorAccountId,
      data: { assumptionId, assumption: target.text, answer, note: confirmation.note },
    });
    // Only manual assumptions changed; keep everything else as last seen.
    return this.persistEvaluation(updated, facts, { keep: (a) => a.tier === 'auto' }, actorAccountId, fence);
  }

  /** Marks a fence as replaced by another. */
  async supersede(oldIdOrKey: string, newIdOrKey: string, actorAccountId: string): Promise<Fence> {
    const old = await this.get(oldIdOrKey);
    const replacement = await this.get(newIdOrKey);
    if (old.id === replacement.id) {
      throw new ValidationFailed([{ field: 'supersededBy', message: 'A fence cannot replace itself' }]);
    }
    return this.setTerminal(old, 'superseded', actorAccountId, { supersededBy: replacement.key }, replacement.key);
  }

  /** Takes a fence down on purpose. */
  /** Removes sample fences (by key) and their history. See FenceRepository.deleteSample. */
  async deleteSample(keys: string[]): Promise<string[]> {
    const fences = (await Promise.all(keys.map((k) => this.repo.getByKey(k)))).filter((f): f is Fence => f !== null);
    await this.repo.deleteSample(fences.map((f) => f.id));
    return fences.map((f) => f.key);
  }

  async retire(idOrKey: string, actorAccountId: string, reason: string): Promise<Fence> {
    if (!reason.trim()) throw new ValidationFailed([{ field: 'reason', message: 'Say why the fence is coming down' }]);
    return this.setTerminal(await this.get(idOrKey), 'retired', actorAccountId, { reason: reason.trim() });
  }

  /** Records that someone went ahead despite a warning. Overrides are part of the audit trail. */
  async recordOverride(idOrKey: string, actorAccountId: string, where: string, reason: string): Promise<FenceEvent> {
    const fence = await this.get(idOrKey);
    if (!reason.trim()) throw new ValidationFailed([{ field: 'reason', message: 'Say why you are going ahead' }]);
    return this.repo.appendEvent({ fenceId: fence.id, type: 'override', actorAccountId, data: { where, reason: reason.trim() } });
  }

  /** Records that new work was flagged as going against this fence. */
  async recordContradiction(fenceId: string, where: string, reason: string, score: number): Promise<FenceEvent> {
    return this.repo.appendEvent({ fenceId, type: 'contradiction_flagged', data: { where, reason, score } });
  }

  // ── Evaluating ─────────────────────────────────────────────────────────

  async evaluate(idOrKey: string, facts: FactProvider, options: EvaluateOptions = {}, actorAccountId?: string): Promise<FenceEvaluation> {
    return this.persistEvaluation(await this.get(idOrKey), facts, options, actorAccountId);
  }

  /**
   * Re-checks every live fence. Used by the scheduled job and by triggers.
   * Teamwork Graph checks are kept as last seen when `keepGraph` is set,
   * because they can only run as a signed-in user.
   */
  async evaluateAll(
    facts: FactProvider,
    { keepGraph = false, only }: { keepGraph?: boolean; only?: (f: Fence) => boolean } = {},
  ): Promise<{ checked: number; changed: FenceEvaluation[] }> {
    const fences = (await this.repo.list({ statuses: LIVE })).filter((f) => !only || only(f));
    const changed: FenceEvaluation[] = [];
    const keep = keepGraph ? (a: Assumption) => a.check?.type === 'graph' : undefined;
    for (const fence of fences) {
      const result = await this.persistEvaluation(fence, facts, { keep });
      if (result.changed) changed.push(result);
    }
    return { checked: fences.length, changed };
  }

  // ── Guarding and explaining ────────────────────────────────────────────

  async checkWork(work: WorkText): Promise<FenceMatch[]> {
    return findContradictions(work, await this.repo.list({ statuses: LIVE }));
  }

  async checkDiff(diff: string, repository?: string): Promise<GuardReport> {
    return checkGuards(await this.repo.list({ statuses: LIVE }), parseUnifiedDiff(diff), { repository });
  }

  /**
   * Explains why something exists from its commit history. Coding agents
   * pass `git log` output for a file; Chesterton resolves the Jira keys it
   * mentions and joins them with fences.
   */
  async explain(subject: string, commits: CommitInfo[], lookup: IssueLookup, repository?: string): Promise<ReasonTrail> {
    const keys = [...new Set(commits.flatMap((c) => extractIssueKeys(c.message)))].slice(0, 100);
    const issues = keys.length ? await lookup(keys) : [];
    const live = await this.repo.list({ statuses: LIVE });
    // A file path: fences whose guards cover it explain it, whatever its commits say.
    const guarded = looksLikePath(subject) ? guardsForPath(live, subject, repository) : new Map<string, string[]>();
    const fences = live.filter(
      (f) =>
        guarded.has(f.id) ||
        [...f.linkedIssues, ...(f.origin.kind === 'incident' || f.origin.kind === 'decision' ? [f.origin.issueKey ?? ''] : [])].some((k) =>
          keys.includes(k),
        ),
    );
    return buildReasonTrail({ subject, commits, issues, fences, guarded });
  }

  async weather(): Promise<Forecast> {
    return forecast(await this.repo.list(), this.clock());
  }

  /** Fences as a JSON document the Bitbucket companion app reads from the repository. */
  async exportForRepository(repository?: string): Promise<RepoFencesFile> {
    const all = await this.repo.list();
    const fences = all.filter(
      (f) => LIVE.includes(f.status) && f.guards.length > 0 && (!repository || !f.scope.repositories?.length || f.scope.repositories.includes(repository)),
    );
    return {
      version: 1,
      exportedAt: this.clock().toISOString(),
      ...fencesFingerprint(all),
      fences: fences.map((f) => ({
        key: f.key,
        title: f.title,
        statement: f.statement,
        rationale: f.rationale,
        status: f.status,
        guards: f.guards,
        scope: f.scope.repositories?.length ? { repositories: f.scope.repositories } : {},
      })),
    };
  }

  // ── Internals ──────────────────────────────────────────────────────────

  /**
   * Evaluates and saves, unless the fence changed in storage while the checks
   * ran (an edit, a retirement, or a concurrent evaluation that changed the
   * status). `base` is the stored version the caller started from. On conflict
   * the stored fence wins and nothing is announced: the next run re-checks.
   */
  private async persistEvaluation(
    fence: Fence,
    facts: FactProvider,
    options: EvaluateOptions,
    actorAccountId?: string,
    base: Fence = fence,
  ): Promise<FenceEvaluation> {
    const result = await evaluateFence(fence, facts, options);
    if (!(await this.repo.saveIfCurrent(result.fence, base))) {
      const fresh = (await this.repo.get(fence.id)) ?? base;
      return { ...result, fence: fresh, status: fresh.status, previousStatus: fresh.status, changed: false };
    }
    if (result.changed) {
      await this.repo.appendEvent({
        fenceId: fence.id,
        type: 'status_changed',
        actorAccountId,
        data: { from: result.previousStatus, to: result.status, explanation: result.explanation },
      });
      await this.onStatusChange?.(result).catch((e: unknown) => console.warn('Status change hook failed', e));
    }
    return result;
  }

  private async setTerminal(
    fence: Fence,
    status: 'superseded' | 'retired',
    actorAccountId: string,
    data: Record<string, unknown>,
    supersededBy?: string,
  ): Promise<Fence> {
    const updated: Fence = { ...fence, status, supersededBy, updatedAt: this.clock().toISOString() };
    await this.repo.save(updated);
    await this.repo.appendEvent({ fenceId: fence.id, type: 'status_changed', actorAccountId, data: { from: fence.status, to: status, ...data } });
    return updated;
  }
}

export type { RepoFencesFile } from '../core/repofile';

/** "src/checkout/payment.ts" yes; "SHOP-12" or "the retry loop" no. */
export function looksLikePath(subject: string): boolean {
  const s = subject.trim();
  return !/\s/.test(s) && (s.includes('/') || /\.[a-z0-9]{1,6}$/i.test(s)) && !/^[A-Z][A-Z0-9_]*-\d+$/.test(s);
}

/**
 * When fences last changed, and a short hash of them. Retired fences count:
 * taking one down must change the fingerprint, or the file would look current.
 */
export function fencesFingerprint(fences: Fence[]): { fencesUpdatedAt?: string; fingerprint: string } {
  const lines = fences.map((f) => `${f.key}:${f.status}:${f.updatedAt}`).sort();
  const fencesUpdatedAt = fences.map((f) => f.updatedAt).sort().at(-1);
  return { fencesUpdatedAt, fingerprint: createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 8) };
}
