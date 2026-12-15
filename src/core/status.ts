import { evaluateAssumption, type FactProvider } from './checks';
import type { Assumption, Evaluation, Fence, FenceStatus } from './types';

/** Statuses a person sets on purpose. Evaluation never moves a fence out of them. */
const TERMINAL: ReadonlySet<FenceStatus> = new Set(['superseded', 'retired']);

export interface AssumptionResult {
  assumption: Assumption;
  evaluation: Evaluation;
}

export interface StatusDecision {
  status: FenceStatus;
  /** Why the status is what it is, in one sentence. */
  explanation: string;
  /** Assumptions that need a person: broken, overdue or uncheckable. */
  attention: AssumptionResult[];
}

/**
 * Derives a fence's status from the latest evaluation of each assumption.
 *
 * The rules, in order:
 * 1. Superseded and retired fences keep their status.
 * 2. If the fence has at least one *reason* assumption and every reason is
 *    broken, nothing is holding the fence up: **safe to remove**.
 * 3. If any *condition* assumption is broken, the decision was made under
 *    circumstances that no longer apply: **under review**.
 * 4. Otherwise the fence is **standing**.
 *
 * `unknown` and `due` evaluations never change the status. They are surfaced
 * as needing attention instead, so a flaky API cannot reopen a decision.
 */
export function decideStatus(fence: Fence, results: AssumptionResult[]): StatusDecision {
  const attention = results.filter((r) => r.evaluation.state !== 'holds');

  if (TERMINAL.has(fence.status)) {
    return {
      status: fence.status,
      explanation: fence.status === 'superseded' ? 'Replaced by a newer fence' : 'Taken down on purpose',
      attention: [],
    };
  }

  const reasons = results.filter((r) => r.assumption.role === 'reason');
  const brokenReasons = reasons.filter((r) => r.evaluation.state === 'broken');
  if (reasons.length > 0 && brokenReasons.length === reasons.length) {
    return {
      status: 'safe_to_remove',
      explanation:
        reasons.length === 1
          ? `The reason it exists is gone: ${brokenReasons[0]!.evaluation.observed}`
          : `All ${reasons.length} reasons it exists are gone`,
      attention,
    };
  }

  const brokenConditions = results.filter(
    (r) => r.assumption.role === 'condition' && r.evaluation.state === 'broken',
  );
  if (brokenConditions.length > 0) {
    const first = brokenConditions[0]!;
    return {
      status: 'under_review',
      explanation:
        brokenConditions.length === 1
          ? `"${first.assumption.text}" is no longer true: ${first.evaluation.observed}`
          : `${brokenConditions.length} assumptions are no longer true`,
      attention,
    };
  }

  return {
    status: 'standing',
    explanation:
      results.length === 0
        ? 'No assumptions to check'
        : `All ${results.length} assumption${results.length === 1 ? '' : 's'} hold or are awaiting confirmation`,
    attention,
  };
}

export interface FenceEvaluation extends StatusDecision {
  fence: Fence;
  previousStatus: FenceStatus;
  changed: boolean;
  results: AssumptionResult[];
}

export interface EvaluateOptions {
  /**
   * Assumptions to leave as they are. Used by the scheduled job for Teamwork
   * Graph checks, which can only run as a signed-in user: their last result is
   * kept instead of being replaced by "could not check".
   */
  keep?: (assumption: Assumption) => boolean;
}

/**
 * Evaluates every assumption of a fence and returns the fence with fresh
 * evaluations and its new status. Does not persist anything.
 */
export async function evaluateFence(
  fence: Fence,
  facts: FactProvider,
  options: EvaluateOptions = {},
): Promise<FenceEvaluation> {
  const results: AssumptionResult[] = [];
  for (const assumption of fence.assumptions) {
    const kept = options.keep?.(assumption) ? assumption.lastEvaluation : undefined;
    const evaluation = kept ?? (await evaluateAssumption(assumption, facts));
    results.push({ assumption, evaluation });
  }
  const decision = decideStatus(fence, results);
  const updated: Fence = {
    ...fence,
    status: decision.status,
    assumptions: results.map(({ assumption, evaluation }) => ({
      ...assumption,
      lastEvaluation: evaluation,
    })),
    updatedAt: decision.status !== fence.status ? facts.now().toISOString() : fence.updatedAt,
  };
  return {
    ...decision,
    fence: updated,
    previousStatus: fence.status,
    changed: decision.status !== fence.status,
    results,
  };
}
