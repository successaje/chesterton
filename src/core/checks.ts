import type { Assumption, Check, ComparisonOp, Evaluation } from './types';

/**
 * Read-only access to the live facts a check needs. The Forge adapters
 * implement this against Jira REST and the Teamwork Graph; tests implement it
 * with plain objects.
 *
 * Every method may throw. A thrown error is reported as an `unknown`
 * evaluation, never as `broken`: Chesterton must not reopen a decision just
 * because an API call failed.
 */
export interface FactProvider {
  now(): Date;
  countIssues(jql: string): Promise<number>;
  /** Returns null when the work item does not exist or is not visible. */
  getIssueStatusCategory(issueKey: string): Promise<'new' | 'indeterminate' | 'done' | null>;
  /** Returns null when the account does not exist. */
  isUserActive(accountId: string): Promise<boolean | null>;
  /**
   * Runs a persisted Teamwork Graph query by catalog name and returns its row
   * count. Throws when no user context is available (graph queries run as the user).
   */
  graphRowCount(query: string, params: Record<string, string>): Promise<number>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function compare(left: number, op: ComparisonOp, right: number): boolean {
  switch (op) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case '==':
      return left === right;
    case '!=':
      return left !== right;
  }
}

/** Describes a check in plain language, for previews and audit entries. */
export function describeCheck(check: Check): string {
  switch (check.type) {
    case 'jql_count':
      return `Work items matching \`${check.jql}\` ${check.op} ${check.value}`;
    case 'issue_status':
      return `${check.issueKey} is ${check.expect === 'open' ? 'still open' : 'done'}`;
    case 'issue_exists':
      return `${check.issueKey} still exists`;
    case 'user_active':
      return `${check.displayName ?? check.accountId} is still an active user`;
    case 'date':
      return `Today is ${check.op} ${check.date}`;
    case 'graph':
      return (
        check.description ??
        `Teamwork Graph query ${check.expect === 'non_empty' ? 'returns results' : 'returns nothing'}`
      );
  }
}

function result(state: Evaluation['state'], observed: string, now: Date): Evaluation {
  return { state, observed, checkedAt: now.toISOString() };
}

/** Evaluates one check against live facts. Never throws. */
export async function evaluateCheck(check: Check, facts: FactProvider): Promise<Evaluation> {
  const now = facts.now();
  try {
    switch (check.type) {
      case 'jql_count': {
        const count = await facts.countIssues(check.jql);
        const holds = compare(count, check.op, check.value);
        return result(
          holds ? 'holds' : 'broken',
          `${count} work item${count === 1 ? '' : 's'} match (needs ${check.op} ${check.value})`,
          now,
        );
      }
      case 'issue_status': {
        const category = await facts.getIssueStatusCategory(check.issueKey);
        if (category === null) {
          return result('broken', `${check.issueKey} no longer exists or is not visible`, now);
        }
        const isDone = category === 'done';
        const holds = check.expect === 'done' ? isDone : !isDone;
        return result(
          holds ? 'holds' : 'broken',
          `${check.issueKey} is ${isDone ? 'done' : 'open'}`,
          now,
        );
      }
      case 'issue_exists': {
        const category = await facts.getIssueStatusCategory(check.issueKey);
        return category === null
          ? result('broken', `${check.issueKey} no longer exists or is not visible`, now)
          : result('holds', `${check.issueKey} exists`, now);
      }
      case 'user_active': {
        const active = await facts.isUserActive(check.accountId);
        const who = check.displayName ?? 'The person';
        if (active === null) return result('broken', `${who} no longer has an account`, now);
        return active
          ? result('holds', `${who} is active`, now)
          : result('broken', `${who} is no longer active`, now);
      }
      case 'date': {
        const target = Date.parse(check.date);
        if (Number.isNaN(target)) return result('unknown', `"${check.date}" is not a date`, now);
        const isBefore = now.getTime() < target;
        const holds = check.op === 'before' ? isBefore : !isBefore;
        const days = Math.round(Math.abs(target - now.getTime()) / DAY_MS);
        const observed = isBefore ? `${days} day${days === 1 ? '' : 's'} until ${check.date}` : `${check.date} passed ${days} day${days === 1 ? '' : 's'} ago`;
        return result(holds ? 'holds' : 'broken', observed, now);
      }
      case 'graph': {
        const rows = await facts.graphRowCount(check.query, check.params);
        const nonEmpty = rows > 0;
        const holds = check.expect === 'non_empty' ? nonEmpty : !nonEmpty;
        return result(
          holds ? 'holds' : 'broken',
          `Teamwork Graph returned ${rows} row${rows === 1 ? '' : 's'}`,
          now,
        );
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return result('unknown', `Could not check: ${message}`, now);
  }
}

/**
 * Evaluates one assumption.
 *
 * - `auto` assumptions run their check.
 * - `manual` and `source` assumptions are `holds` while their last
 *   confirmation is fresh, and `due` once it is older than the cadence.
 */
export async function evaluateAssumption(
  assumption: Assumption,
  facts: FactProvider,
): Promise<Evaluation> {
  const now = facts.now();
  if (assumption.tier === 'auto') {
    if (!assumption.check) return result('unknown', 'No check configured', now);
    return evaluateCheck(assumption.check, facts);
  }

  const cadence = assumption.cadenceDays ?? 30;
  const confirmation = assumption.lastConfirmation;
  if (!confirmation) {
    return result('due', 'Never confirmed', now);
  }
  if (confirmation.answer === 'no_longer_true') {
    return result('broken', confirmation.note ? `Marked no longer true: ${confirmation.note}` : 'Marked no longer true', now);
  }
  const confirmed = Date.parse(confirmation.at);
  const ageDays = Math.floor((now.getTime() - confirmed) / DAY_MS);
  if (ageDays >= cadence) {
    return result('due', `Last confirmed ${ageDays} days ago (every ${cadence} days)`, now);
  }
  const left = cadence - ageDays;
  return result(
    'holds',
    `Confirmed ${ageDays === 0 ? 'today' : `${ageDays} day${ageDays === 1 ? '' : 's'} ago`}; next check in ${left} day${left === 1 ? '' : 's'}`,
    now,
  );
}
