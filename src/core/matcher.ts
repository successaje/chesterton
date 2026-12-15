import type { Fence } from './types';

/**
 * Finds fences that a piece of new work (a Jira work item, a Confluence page,
 * a prompt to a coding agent) might go against.
 *
 * Deliberately deterministic: scope gating first, then term overlap, with a
 * strong boost when the text names something the fence explicitly rejected.
 * Every match carries the words that triggered it, so the person seeing a
 * warning can judge it in a second. No LLM is involved.
 */

export interface WorkText {
  title: string;
  description?: string;
  project?: string;
  components?: string[];
  labels?: string[];
}

export interface FenceMatch {
  fence: Fence;
  /** 0..1. Matches below the threshold are not returned. */
  score: number;
  /** A rejected alternative the text mentions, if any. This is the strongest signal. */
  rejectedMention?: string;
  /** Distinctive terms shared by the work and the fence. */
  sharedTerms: string[];
  reason: string;
}

const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being
  below between both but by can could did do does doing down during each few for from further had has
  have having he her here hers him his how i if in into is it its itself just let me more most my no nor
  not now of off on once only or other our ours out over own same she should so some such than that the
  their theirs them then there these they this those through to too under until up us use used using very
  was we were what when where which while who whom why will with would you your yours new add make
  should need needs want wants get got via per etc ok please issue ticket task story bug work item`
    .split(/\s+/)
    .filter(Boolean),
);

/** Lowercases, splits on non-word characters, drops stopwords, and lightly stems. */
export function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[`*_#>[\](){}"'.,;:!?|/\\]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t))
    .map(stem);
}

/** A tiny suffix stripper. Good enough to match "migrating" with "migration". */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  for (const suffix of ['ations', 'ation', 'ating', 'ates', 'ated', 'ate', 'ings', 'ing', 'ers', 'ies', 'ed', 'es', 's']) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      return suffix === 'ies' ? `${word.slice(0, -3)}y` : word.slice(0, -suffix.length);
    }
  }
  return word;
}

function inScope(fence: Fence, work: WorkText): boolean {
  const { projects, components, labels } = fence.scope;
  if (projects?.length && work.project && !projects.includes(work.project)) return false;
  const lower = (xs?: string[]) => (xs ?? []).map((x) => x.toLowerCase());
  if (components?.length && work.components?.length) {
    const want = new Set(lower(components));
    if (!lower(work.components).some((c) => want.has(c))) return false;
  }
  if (labels?.length && work.labels?.length) {
    const want = new Set(lower(labels));
    if (!lower(work.labels).some((l) => want.has(l))) return false;
  }
  return true;
}

/** Does the text mention the alternative as a whole phrase (after normalising)? */
function mentions(textTerms: string[], phrase: string): boolean {
  const p = terms(phrase);
  if (p.length === 0) return false;
  for (let i = 0; i + p.length <= textTerms.length; i++) {
    if (p.every((t, j) => textTerms[i + j] === t)) return true;
  }
  return false;
}

export interface MatchOptions {
  /** Minimum score to report. Defaults to 0.34. */
  threshold?: number;
  limit?: number;
}

/**
 * Returns fences the work might contradict, best first.
 * Only fences that are still in force (standing or under review) are considered.
 */
export function findContradictions(
  work: WorkText,
  fences: Fence[],
  options: MatchOptions = {},
): FenceMatch[] {
  const threshold = options.threshold ?? 0.34;
  const workTerms = terms(`${work.title} ${work.description ?? ''}`);
  const workSet = new Set(workTerms);
  if (workSet.size === 0) return [];

  // Document frequency across fences, so terms every fence uses count for less.
  const live = fences.filter((f) => f.status === 'standing' || f.status === 'under_review');
  const fenceTerms = live.map(
    (f) => new Set(terms(`${f.title} ${f.statement} ${f.rejectedAlternatives.join(' ')}`)),
  );
  const df = new Map<string, number>();
  for (const set of fenceTerms) for (const t of set) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log(1 + live.length / (df.get(t) ?? 1));

  const matches: FenceMatch[] = [];
  live.forEach((fence, i) => {
    if (!inScope(fence, work)) return;
    const set = fenceTerms[i]!;
    const shared = [...set].filter((t) => workSet.has(t));

    const rejectedMention = fence.rejectedAlternatives.find((alt) => mentions(workTerms, alt));
    // One shared word is a coincidence, not a contradiction.
    if (!rejectedMention && shared.length < 2) return;

    const weight = (xs: Iterable<string>) => [...xs].reduce((sum, t) => sum + idf(t), 0);
    const denominator = Math.min(weight(set), weight(workSet)) || 1;
    const overlap = weight(shared) / denominator;

    const score = Math.min(1, rejectedMention ? 0.6 + overlap * 0.4 : overlap);
    if (score < threshold) return;

    const top = shared.sort((a, b) => idf(b) - idf(a)).slice(0, 5);
    const reason = rejectedMention
      ? `Mentions "${rejectedMention}", which ${fence.key} considered and rejected`
      : `Shares ${top.map((t) => `"${t}"`).join(', ')} with ${fence.key}`;
    matches.push({ fence, score: Math.round(score * 100) / 100, rejectedMention, sharedTerms: top, reason });
  });

  return matches.sort((a, b) => b.score - a.score).slice(0, options.limit ?? 5);
}
