import type { Fence } from './types';

/**
 * The Chesterton history engine: answers "why does this exist?" from data the
 * team already has, with no setup.
 *
 *   file or line  →  commits that shaped it  →  Jira keys in their messages
 *                 →  work items, incidents and fences  →  a ranked reason trail
 *
 * It also notices one pattern people forget and that matters most:
 * **someone removed this before, and it had to be put back.**
 */

export interface CommitInfo {
  hash: string;
  message: string;
  author?: string;
  date: string;
}

export interface IssueInfo {
  key: string;
  summary: string;
  issueType: string;
  priority?: string;
  statusCategory: 'new' | 'indeterminate' | 'done';
  labels?: string[];
  created?: string;
}

export type ReasonKind = 'incident' | 'fence' | 'decision' | 'work';

export interface ReasonEntry {
  kind: ReasonKind;
  key: string;
  title: string;
  /** One-line explanation of why this entry is on the trail. */
  why: string;
  /** Higher is more important. Used for ranking. */
  weight: number;
  commits: string[];
}

export interface Reversal {
  /** The commit that put things back. */
  revertCommit: string;
  /** The subject of the change that was rolled back. */
  revertedSubject: string;
  date: string;
}

export interface ReasonTrail {
  subject: string;
  commitCount: number;
  entries: ReasonEntry[];
  reversals: Reversal[];
  risk: 'high' | 'medium' | 'low';
  headline: string;
}

const KEY_PATTERN = /\b([A-Z][A-Z0-9_]{1,9}-\d{1,7})\b/g;

/** Extracts unique Jira keys from text, in order of first appearance. */
export function extractIssueKeys(text: string): string[] {
  const seen = new Set<string>();
  for (const match of text.matchAll(KEY_PATTERN)) seen.add(match[1]!);
  return [...seen];
}

const INCIDENT_TYPES = /incident|outage|problem|post[- ]?incident|postmortem/i;
const INCIDENT_LABELS = /^(incident|outage|postmortem|post-incident|sev[0-3]|p[0-1])$/i;
const DECISION_TYPES = /decision|adr|rfc|spike/i;
const HIGH_PRIORITY = /highest|blocker|critical|high|p0|p1|sev ?[01]/i;

export function isIncident(issue: IssueInfo): boolean {
  if (INCIDENT_TYPES.test(issue.issueType)) return true;
  if (issue.labels?.some((l) => INCIDENT_LABELS.test(l))) return true;
  return /bug/i.test(issue.issueType) && HIGH_PRIORITY.test(issue.priority ?? '');
}

export function isDecision(issue: IssueInfo): boolean {
  return DECISION_TYPES.test(issue.issueType) || !!issue.labels?.some((l) => /^(decision|adr)$/i.test(l));
}

/** Finds commits that undid an earlier removal: `Revert "Remove retry loop"`. */
export function findReversals(commits: CommitInfo[]): Reversal[] {
  const out: Reversal[] = [];
  for (const c of commits) {
    const subject = c.message.split('\n')[0] ?? '';
    const match = /^Revert\s+"(.+)"\s*$/i.exec(subject);
    if (!match) continue;
    const reverted = match[1]!;
    // A revert of a revert puts the removal back in place; not a warning sign.
    if (/^Revert\s+"/i.test(reverted)) continue;
    if (/\b(remove|delete|drop|strip|disable|rip out|clean ?up|simplif)/i.test(reverted)) {
      out.push({ revertCommit: c.hash, revertedSubject: reverted, date: c.date });
    }
  }
  return out;
}

export interface TrailInput {
  subject: string;
  commits: CommitInfo[];
  issues: IssueInfo[];
  fences: Fence[];
  /** For a file: what each fence (by id) guards in it, e.g. "removing `withRetry`". */
  guarded?: Map<string, string[]>;
}

/** Builds the reason trail for a file, a line range or a work item. */
export function buildReasonTrail({ subject, commits, issues, fences, guarded }: TrailInput): ReasonTrail {
  const issueByKey = new Map(issues.map((i) => [i.key, i]));
  const commitsByKey = new Map<string, string[]>();
  for (const c of commits) {
    for (const key of extractIssueKeys(c.message)) {
      const list = commitsByKey.get(key) ?? [];
      list.push(c.hash.slice(0, 7));
      commitsByKey.set(key, list);
    }
  }

  const entries: ReasonEntry[] = [];
  const fenceIssueKeys = new Set<string>();

  for (const fence of fences) {
    if (fence.status === 'retired' || fence.status === 'superseded') continue;
    const related = [
      ...fence.linkedIssues,
      ...(fence.origin.kind === 'incident' ? [fence.origin.issueKey] : []),
      ...(fence.origin.kind === 'decision' && fence.origin.issueKey ? [fence.origin.issueKey] : []),
    ];
    related.forEach((k) => fenceIssueKeys.add(k));
    const fenceCommits = related.flatMap((k) => commitsByKey.get(k) ?? []);
    const guards = guarded?.get(fence.id);
    const guardNote = guards?.length ? `Guards ${guards.join(' and ')} in ${subject}. ` : '';
    entries.push({
      kind: 'fence',
      key: fence.key,
      title: fence.title,
      why:
        guardNote +
        (fence.status === 'safe_to_remove'
          ? `Fence is safe to remove: ${fence.rationale}`
          : fence.status === 'under_review'
            ? `Fence under review: ${fence.rationale}`
            : fence.rationale),
      weight: (fence.status === 'safe_to_remove' ? 40 : 100) + (guards?.length ? 10 : 0),
      commits: [...new Set(fenceCommits)],
    });
  }

  for (const [key, hashes] of commitsByKey) {
    const issue = issueByKey.get(key);
    if (!issue) continue;
    const incident = isIncident(issue);
    const decision = !incident && isDecision(issue);
    const kind: ReasonKind = incident ? 'incident' : decision ? 'decision' : 'work';
    const base = incident ? 80 : decision ? 60 : 10;
    const priorityBoost = HIGH_PRIORITY.test(issue.priority ?? '') ? 10 : 0;
    const fenced = fenceIssueKeys.has(key) ? 5 : 0;
    entries.push({
      kind,
      key,
      title: issue.summary,
      why:
        kind === 'incident'
          ? `Change made in response to ${issue.priority ? `a ${issue.priority} ` : 'an '}${issue.issueType.toLowerCase()}`
          : kind === 'decision'
            ? `Change made to carry out a recorded decision`
            : `Change made for ${issue.issueType.toLowerCase()} work`,
      weight: base + priorityBoost + fenced + Math.min(hashes.length, 5),
      commits: hashes,
    });
  }

  entries.sort((a, b) => b.weight - a.weight || a.key.localeCompare(b.key));
  const reversals = findReversals(commits);

  const incidents = entries.filter((e) => e.kind === 'incident');
  const liveFences = entries.filter((e) => e.kind === 'fence' && e.weight >= 100);
  const risk: ReasonTrail['risk'] =
    liveFences.length > 0 || reversals.length > 0 || incidents.length > 0
      ? 'high'
      : entries.some((e) => e.kind === 'decision')
        ? 'medium'
        : 'low';

  return {
    subject,
    commitCount: commits.length,
    entries,
    reversals,
    risk,
    headline: headline(subject, commits.length, entries, reversals),
  };
}

function headline(
  subject: string,
  commitCount: number,
  entries: ReasonEntry[],
  reversals: Reversal[],
): string {
  if (commitCount === 0 && entries.length === 0) return `No history found for ${subject}`;
  const parts: string[] = [];
  const top = entries[0];
  if (top?.kind === 'fence') parts.push(`Guarded by ${top.key}: ${top.title}`);
  else if (top?.kind === 'incident') parts.push(`Exists because of ${top.key}: ${top.title}`);
  else if (top?.kind === 'decision') parts.push(`Follows decision ${top.key}: ${top.title}`);
  else parts.push(`Shaped by ${commitCount} change${commitCount === 1 ? '' : 's'}`);

  if (reversals.length > 0) {
    parts.push(
      reversals.length === 1
        ? `It was removed once before and had to be put back`
        : `It was removed ${reversals.length} times before and put back each time`,
    );
  }
  return parts.join('. ') + '.';
}
