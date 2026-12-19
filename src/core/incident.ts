import type { FenceInput } from './validate';

/**
 * Turning a closed incident into a draft fence. When an incident is resolved
 * by a change, that change is exactly the kind of code that gets "cleaned up"
 * a year later. Chesterton offers a fence for it, filled in from the incident
 * and its fix, for a person to review. Nothing is created without them.
 */

export interface LinkedItem {
  key: string;
  title: string;
  /** The link as Jira words it from the incident's side, e.g. "is fixed by". */
  relation: string;
  done: boolean;
}

export interface IncidentFacts {
  key: string;
  title: string;
  issueType: string;
  labels: string[];
  done: boolean;
  project?: string;
  links: LinkedItem[];
}

export type FenceDraft = Required<Pick<FenceInput, 'title' | 'statement' | 'rationale' | 'assumptions' | 'linkedIssues'>> & {
  /** The work items the draft calls the fix. */
  fixes: string[];
};

const INCIDENT_TYPE = /\b(incident|outage|post-?mortem|sev ?\d)\b/i;
const INCIDENT_LABELS = new Set(['incident', 'outage', 'postmortem', 'post-mortem', 'sev1', 'sev2']);
const FIX_RELATION = /\b(fix|fixe[sd]|resolve[sd]?|remediat|caus|implement)/i;

export function isIncident(f: Pick<IncidentFacts, 'issueType' | 'labels'>): boolean {
  return INCIDENT_TYPE.test(f.issueType) || f.labels.some((l) => INCIDENT_LABELS.has(l.toLowerCase()));
}

/** The linked work items that look like the fix: done, preferring links that say "fixes" or "resolves". */
export function fixesOf(links: LinkedItem[]): LinkedItem[] {
  const done = links.filter((l) => l.done);
  const named = done.filter((l) => FIX_RELATION.test(l.relation));
  return (named.length ? named : done).slice(0, 3);
}

function clip(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

/** A draft fence for a closed incident with a fix, or null when there is nothing to protect. */
export function incidentDraft(f: IncidentFacts): FenceDraft | null {
  if (!f.done || !isIncident(f)) return null;
  const fixes = fixesOf(f.links);
  if (fixes.length === 0) return null;
  const fix = fixes[0]!;
  const fixNames = fixes.map((x) => `${x.key} "${x.title}"`).join(', ');
  return {
    title: clip(`Keep the fix for ${f.key}: ${fix.title}`, 120),
    statement: clip(`Keep the change from ${fixNames} in place.`, 1000),
    rationale: clip(
      `${f.key} "${f.title}" was resolved by ${fixNames}. Removing or reworking that change may bring the incident back. Before you take this fence down, check that the cause is gone, not just that the incident is closed.`,
      4000,
    ),
    assumptions: [
      {
        text: `The cause of ${f.key} can still happen`,
        tier: 'manual',
        role: 'reason',
        cadenceDays: 90,
      },
    ],
    linkedIssues: [f.key, ...fixes.map((x) => x.key)],
    fixes: fixes.map((x) => x.key),
  };
}

/** The comment that offers the draft on the incident. */
export function incidentDraftComment(f: IncidentFacts, draft: FenceDraft): string[] {
  return [
    `📝 Chesterton: ${f.key} is closed, and ${draft.fixes.join(', ')} looks like the fix.`,
    `Fixes like this are what gets "cleaned up" a year later. A fence is drafted for it: "${draft.title}". Open the Chesterton panel on this work item to review it and put it up, or ignore this and nothing happens.`,
  ];
}
