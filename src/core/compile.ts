import type { AssumptionRole, AssumptionTier, Check, ComparisonOp } from './types';
import { extractIssueKeys } from './history';

/**
 * The assumption compiler.
 *
 * A person writes an assumption in plain words. The compiler proposes how
 * Chesterton can know whether it is still true:
 *
 * - **auto**: a {@link Check} the platform evaluates on its own,
 * - **source**: checkable once a data source is connected (contracts, budgets, metrics),
 * - **manual**: a person confirms it on a schedule.
 *
 * The compiler only *proposes*. A person always confirms the check against a
 * live preview before it is saved, and evaluation itself is deterministic.
 * When a vague assumption has a measurable stand-in, the compiler suggests it
 * so the assumption can move up a tier.
 */

export interface CompileContext {
  /** Jira project keys on the site, used to spot "in MOB" style references. */
  projectKeys?: string[];
  /** People mentioned with the assumption, e.g. from an @mention picker. */
  mentions?: Array<{ accountId: string; displayName: string }>;
  now?: Date;
  /**
   * Whether Teamwork Graph queries are registered for this app. When false,
   * ownership assumptions are confirmed by a person instead of proposing a
   * check that can't run. Defaults to true.
   */
  graph?: boolean;
}

export interface Proposal {
  tier: AssumptionTier;
  role: AssumptionRole;
  /** Present when tier is auto. May still need input (see `needsInput`). */
  check?: Check;
  /** Fields a person must fill in before the check can run. */
  needsInput: Array<'jql' | 'accountId' | 'issueKey' | 'date' | 'component'>;
  /** Why the compiler chose this, shown next to the badge. */
  explanation: string;
  /** For manual and source assumptions: a measurable stand-in, if one exists. */
  proxy?: { text: string; check: Check; needsInput: Proposal['needsInput'] };
  cadenceDays?: number;
}

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/** Finds the first date in text. Supports ISO dates, "15 Jan 2027", "Jan 15, 2027" and "June 2027". */
export function findDate(text: string): string | null {
  const iso = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const monthName = `(${MONTHS.map((m) => m.slice(0, 3)).join('|')})[a-z]*\\.?`;
  const pad = (n: number) => String(n).padStart(2, '0');
  const toIso = (y: string, m: string, d = '1') => {
    const month = MONTHS.findIndex((name) => name.startsWith(m.toLowerCase().slice(0, 3))) + 1;
    return `${y}-${pad(month)}-${pad(Number(d))}`;
  };

  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthName}\\s+(\\d{4})\\b`, 'i').exec(text);
  if (dayFirst) return toIso(dayFirst[3]!, dayFirst[2]!, dayFirst[1]!);
  const monthFirst = new RegExp(`\\b${monthName}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i').exec(text);
  if (monthFirst) return toIso(monthFirst[3]!, monthFirst[1]!, monthFirst[2]!);
  const monthYear = new RegExp(`\\b${monthName}\\s+(\\d{4})\\b`, 'i').exec(text);
  if (monthYear) return toIso(monthYear[2]!, monthYear[1]!);
  return null;
}

const COUNT_PHRASES: Array<{ pattern: RegExp; op: ComparisonOp; offset?: number }> = [
  { pattern: /\b(?:fewer|less) than (\d+)\b/i, op: '<' },
  { pattern: /\bunder (\d+)\b/i, op: '<' },
  { pattern: /\b(?:at most|no more than|up to) (\d+)\b/i, op: '<=' },
  { pattern: /\b(?:more|greater) than (\d+)\b/i, op: '>' },
  { pattern: /\bover (\d+)\b/i, op: '>' },
  { pattern: /\b(?:at least|no fewer than) (\d+)\b/i, op: '>=' },
  { pattern: /\b(?:exactly|only) (\d+)\b/i, op: '==' },
  { pattern: /\bno (?:open |new |active |unresolved )(?:[\w-]+\s+)?[\w-]+s\b/i, op: '==', offset: 0 },
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, twenty: 20, fifty: 50, hundred: 100,
};

function normaliseNumbers(text: string): string {
  return text.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|fifty|hundred)\b/gi, (w) =>
    String(NUMBER_WORDS[w.toLowerCase()]),
  );
}

/** Guesses whether the assumption is a reason the fence exists or a condition of the decision. */
export function guessRole(text: string): AssumptionRole {
  if (/\b(because|exists for|protects against|caused by|incident|outage|to prevent|guards against|still (?:open|happening|a risk))\b/i.test(text)) {
    return 'reason';
  }
  return 'condition';
}

const SOURCE_HINTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(contract|licen[cs]e|vendor|renewal|subscription|agreement)\b/i, label: 'contracts' },
  { pattern: /\b(budget|cost|price|spend|invoice|pricing)\b/i, label: 'finance data' },
  { pattern: /\b(latency|traffic|load|throughput|uptime|error rate|p9\d|qps|rps|cpu|memory)\b/i, label: 'metrics' },
  { pattern: /\b(regulat|complian|law|legal|gdpr|hipaa|sox|audit)\w*/i, label: 'compliance records' },
];

function projectFrom(text: string, ctx: CompileContext): string | null {
  for (const key of ctx.projectKeys ?? []) {
    if (new RegExp(`\\b${key}\\b`).test(text)) return key;
  }
  return null;
}

/** Proposes how to check one assumption. Pure and synchronous. */
export function compileAssumption(raw: string, ctx: CompileContext = {}): Proposal {
  const text = normaliseNumbers(raw.trim());
  const role = guessRole(text);

  // 1. A specific work item: "INC-231 is still open", "SHOP-12 ships first".
  const keys = extractIssueKeys(text).filter((k) => !(ctx.projectKeys ?? []).includes(k));
  if (keys.length > 0) {
    const issueKey = keys[0]!;
    if (/\b(exists?|around|kept|still there)\b/i.test(text)) {
      return { tier: 'auto', role, check: { type: 'issue_exists', issueKey }, needsInput: [], explanation: `Watches whether ${issueKey} still exists` };
    }
    const done = /\b(done|fixed|resolved|closed|shipped|released|complete[ds]?|finished)\b/i.test(text) && !/\bnot (?:yet )?(?:done|fixed|resolved|closed|shipped)/i.test(text);
    return {
      tier: 'auto',
      role,
      check: { type: 'issue_status', issueKey, expect: done ? 'done' : 'open' },
      needsInput: [],
      explanation: `Watches the status of ${issueKey}`,
    };
  }

  // 2. A date: "until the contract renews on 2027-06-30", "before March 2027".
  const date = findDate(text);
  if (date) {
    const op = /\b(after|since|from|once|starting)\b/i.test(text) ? 'after' : 'before';
    return {
      tier: 'auto',
      role,
      check: { type: 'date', op, date },
      needsInput: [],
      explanation: `Checks today against ${date}`,
    };
  }

  // 3. A person: "while @Priya owns payments".
  const mention = ctx.mentions?.find((m) => text.toLowerCase().includes(m.displayName.toLowerCase()));
  if (mention || /@\w+|\b(still (?:on the team|here|at the company|with us|leads))\b/i.test(text)) {
    return {
      tier: 'auto',
      role,
      check: {
        type: 'user_active',
        accountId: mention?.accountId ?? '',
        displayName: mention?.displayName,
      },
      needsInput: mention ? [] : ['accountId'],
      explanation: mention ? `Watches whether ${mention.displayName} is still active` : 'Pick the person to watch',
    };
  }

  // 4. Ownership in the Teamwork Graph: "Team Payments owns the checkout service".
  const owns = /\b(?:team\s+)?([\w-]+(?:\s+[\w-]+)?)\s+(?:still\s+)?owns?\s+(?:the\s+)?([\w-]+(?:\s+[\w-]+)?)/i.exec(text);
  if (owns && !/\bnobody\b/i.test(owns[1]!)) {
    const team = owns[1]!.replace(/^team\s+/i, '').trim();
    const component = owns[2]!.replace(/\s+(?:service|component|repo|repository)$/i, '').trim();
    if (ctx.graph === false) {
      return {
        tier: 'manual',
        role,
        needsInput: [],
        cadenceDays: 90,
        explanation: `A person confirms that ${team} still owns ${component}. Once Teamwork Graph queries are set up for Chesterton, this is checked automatically`,
      };
    }
    return {
      tier: 'auto',
      role,
      check: {
        type: 'graph',
        query: 'team_owns_component',
        params: { team, component },
        expect: 'non_empty',
        description: `${team} still owns ${component} (Teamwork Graph)`,
      },
      needsInput: [],
      explanation: `Asks the Teamwork Graph who owns ${component}`,
    };
  }

  // 5. Facts that live outside Jira: contracts, budgets, metrics.
  const source = SOURCE_HINTS.find((h) => h.pattern.test(text));
  if (source) {
    return {
      tier: 'source',
      role,
      needsInput: [],
      cadenceDays: 30,
      explanation: `Lives in ${source.label}. A person confirms it every 30 days until that source is connected`,
      proxy: proxyFor(text),
    };
  }

  // 6. A count: "fewer than 5 mobile clients", "no open P1 bugs in SHOP".
  for (const { pattern, op, offset } of COUNT_PHRASES) {
    const match = pattern.exec(text);
    if (!match) continue;
    const value = offset ?? Number(match[1]);
    const project = projectFrom(text, ctx);
    const jql = project ? `project = ${project}` : '';
    return {
      tier: 'auto',
      role,
      check: { type: 'jql_count', jql, op, value },
      needsInput: jql ? [] : ['jql'],
      explanation: jql
        ? `Counts work items in ${project} (refine the JQL if needed)`
        : 'Counts Jira work items. Write the JQL that finds them',
    };
  }

  // 7. Everything else is confirmed by a person.
  return {
    tier: 'manual',
    role,
    needsInput: [],
    cadenceDays: 30,
    explanation: 'Too open-ended to check automatically. A person confirms it every 30 days',
    proxy: proxyFor(text),
  };
}

/** Suggests a measurable stand-in for a vague assumption, when there is a well-known one. */
export function proxyFor(text: string): Proposal['proxy'] {
  if (/\b(capacity|bandwidth|overloaded|stretched|time to)\b/i.test(text)) {
    return {
      text: 'Open work assigned to the team stays under a limit',
      check: { type: 'jql_count', jql: 'statusCategory != Done AND assignee in membersOf("<team>")', op: '<', value: 40 },
      needsInput: ['jql'],
    };
  }
  if (/\b(customers?|users?|clients?)\b.*\b(want|ask|request|need|care)\b/i.test(text)) {
    return {
      text: 'Customer requests about this stay under a limit',
      check: { type: 'jql_count', jql: 'type = "Feature request" AND text ~ "<topic>"', op: '<', value: 10 },
      needsInput: ['jql'],
    };
  }
  if (/\b(stable|reliable|incidents?|outages?)\b/i.test(text)) {
    return {
      text: 'No new incidents about this in the last 90 days',
      check: { type: 'jql_count', jql: 'type = Incident AND created >= -90d AND text ~ "<topic>"', op: '==', value: 0 },
      needsInput: ['jql'],
    };
  }
  return undefined;
}
