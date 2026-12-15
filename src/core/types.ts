/**
 * Chesterton's domain model.
 *
 * A **fence** is anything a team put in place on purpose: a decision, a guard
 * in the code, a workflow rule. Every fence carries its **reason** (why it was
 * put up) and its **assumptions** (what has to stay true for the reason to
 * hold). Assumptions that the platform can verify are compiled into
 * **checks**; the rest are confirmed by a person on a schedule.
 *
 * This module is pure data. It has no Forge or network dependencies, so the
 * whole engine can be unit tested in isolation.
 */

/** Lifecycle of a fence. */
export type FenceStatus =
  /** All assumptions hold. The fence is doing its job. */
  | 'standing'
  /** A condition assumption broke. A human should re-decide. */
  | 'under_review'
  /** Every reason the fence exists is gone. It can be taken down safely. */
  | 'safe_to_remove'
  /** Replaced by a newer fence. Kept for history. */
  | 'superseded'
  /** Taken down on purpose. Kept for history. */
  | 'retired';

/** Where a fence came from. */
export type FenceOrigin =
  | { kind: 'incident'; issueKey: string }
  | { kind: 'decision'; issueKey?: string; pageId?: string }
  | { kind: 'derived'; source: 'commit-history' | 'issue-history'; ref: string }
  | { kind: 'manual' };

/** How strictly a guard is enforced when a change trips it. */
export type GuardMode = 'warn' | 'block';

/**
 * A guard is a deterministic rule that recognises a change which would go
 * against the fence. Guards never use an LLM, so judges and reviewers can
 * predict exactly what they will do.
 */
export type GuardRule =
  /** Any change touching files that match the glob. */
  | { type: 'path'; glob: string; mode: GuardMode }
  /** Adding a dependency with this name (package.json, requirements.txt, go.mod, ...). */
  | { type: 'dependency'; name: string; mode: GuardMode }
  /** Removing a line that matches the pattern, optionally only in files matching a glob. */
  | { type: 'removal'; pattern: string; glob?: string; mode: GuardMode }
  /** Adding a line that matches the pattern, optionally only in files matching a glob. */
  | { type: 'addition'; pattern: string; glob?: string; mode: GuardMode };

export type ComparisonOp = '<' | '<=' | '>' | '>=' | '==' | '!=';

/**
 * A check is the machine-verifiable form of an assumption.
 * Each check is evaluated against live data by a {@link FactProvider}.
 */
export type Check =
  /** Count of Jira work items matching JQL compared with a number. */
  | { type: 'jql_count'; jql: string; op: ComparisonOp; value: number }
  /** A work item's status category is (or is not) one of the given categories. */
  | {
      type: 'issue_status';
      issueKey: string;
      expect: 'open' | 'done';
    }
  /** A work item still exists (it was not deleted or moved away). */
  | { type: 'issue_exists'; issueKey: string }
  /** A person is still an active user of the site. */
  | { type: 'user_active'; accountId: string; displayName?: string }
  /** Today is before (or after) a date, e.g. a contract renewal. ISO date. */
  | { type: 'date'; op: 'before' | 'after'; date: string }
  /**
   * A Teamwork Graph query returns rows (or returns none). `query` names a
   * persisted query from the app's catalog (raw Cypher is not allowed at
   * runtime). Graph checks run as the signed-in user, so they are refreshed
   * whenever someone views the fence rather than by the nightly job.
   */
  | {
      type: 'graph';
      query: string;
      params: Record<string, string>;
      expect: 'non_empty' | 'empty';
      description?: string;
    };

/**
 * How Chesterton can know whether an assumption is true.
 * - `auto`: compiled to a {@link Check} and evaluated automatically.
 * - `source`: checkable once a data source is connected; behaves like `manual` until then.
 * - `manual`: a person confirms it on a schedule.
 */
export type AssumptionTier = 'auto' | 'source' | 'manual';

/**
 * What it means for the fence when this assumption stops being true.
 * - `reason`: the assumption *is* a reason the fence exists. When every
 *   reason is gone, the fence is safe to remove.
 * - `condition`: the decision was made under this condition. When it breaks,
 *   the decision goes back for review.
 */
export type AssumptionRole = 'reason' | 'condition';

export type EvaluationState =
  /** The assumption is still true. */
  | 'holds'
  /** The assumption is no longer true. */
  | 'broken'
  /** The check could not run (permissions, missing data, network). */
  | 'unknown'
  /** A manual assumption whose confirmation is overdue. */
  | 'due';

export interface Evaluation {
  state: EvaluationState;
  /** Human-readable observation, e.g. "6 work items match (limit < 5)". */
  observed: string;
  /** ISO timestamp. */
  checkedAt: string;
}

/** A person's answer to "is this still true?". */
export interface Confirmation {
  at: string;
  answer: 'still_true' | 'no_longer_true';
  byAccountId?: string;
  note?: string;
}

export interface Assumption {
  id: string;
  /** The assumption in the words of the person who wrote it. */
  text: string;
  tier: AssumptionTier;
  role: AssumptionRole;
  /** Required when tier is `auto`. */
  check?: Check;
  /** For `manual` and `source` tiers: how often a person must confirm it. */
  cadenceDays?: number;
  /** For `manual` and `source` tiers: the latest answer from a person. */
  lastConfirmation?: Confirmation;
  /** Who confirms manual assumptions. Defaults to the fence owner. */
  confirmerAccountId?: string;
  lastEvaluation?: Evaluation;
}

/** Narrows which work and code a fence governs. Empty scope means "everywhere". */
export interface FenceScope {
  projects?: string[];
  components?: string[];
  labels?: string[];
  repositories?: string[];
  paths?: string[];
}

export interface Fence {
  id: string;
  /** Short, human-friendly key, e.g. "FENCE-12". */
  key: string;
  title: string;
  /** What was decided, in one sentence. */
  statement: string;
  /** Why the fence was put up. */
  rationale: string;
  /** Options that were considered and rejected. Used to catch contradictions. */
  rejectedAlternatives: string[];
  status: FenceStatus;
  ownerAccountId: string;
  origin: FenceOrigin;
  scope: FenceScope;
  guards: GuardRule[];
  assumptions: Assumption[];
  /** Jira work items this fence is attached to. */
  linkedIssues: string[];
  supersededBy?: string;
  createdAt: string;
  updatedAt: string;
}

/** Audit-trail event. Events are hash-chained so tampering is detectable. */
export type FenceEventType =
  | 'created'
  | 'updated'
  | 'evaluated'
  | 'status_changed'
  | 'confirmed'
  | 'override'
  | 'contradiction_flagged'
  | 'guard_tripped';

export interface FenceEvent {
  id: string;
  fenceId: string;
  type: FenceEventType;
  actorAccountId?: string;
  at: string;
  data: Record<string, unknown>;
  prevHash: string;
  hash: string;
}
