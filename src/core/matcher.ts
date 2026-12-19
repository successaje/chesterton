import { FAMILIES, familiesOf, type Family } from './kin';
import type { Fence } from './types';

/**
 * Finds fences that a piece of new work (a Jira work item, a Confluence page,
 * a prompt to a coding agent) might go against.
 *
 * Deliberately deterministic: scope gating first, then term overlap, with a
 * strong boost when the text names something the fence explicitly rejected,
 * a slightly smaller one when it names a sibling of a rejected option
 * (DynamoDB when MongoDB was rejected), and a small one when it proposes a
 * different tool for a job the fence settled (Redis where Postgres was chosen).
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
  /** A technology of the same family as a rejected option: "dynamodb" for "MongoDB". */
  kinMention?: { mentioned: string; rejected: string; family: string };
  /** A different tool for the same job the fence settled on. */
  sameJob?: { mentioned: string; chosen: string; family: string };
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

/** Family members the text names, with their families. */
function namedMembers(textTerms: string[]): Array<{ member: string; family: Family }> {
  const out: Array<{ member: string; family: Family }> = [];
  for (const family of FAMILIES) for (const member of family.members) if (mentions(textTerms, member)) out.push({ member, family });
  return out;
}

function sameTech(a: string, b: string): boolean {
  return terms(a).join(' ') === terms(b).join(' ');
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

  const workNamed = namedMembers(workTerms);
  const matches: FenceMatch[] = [];
  live.forEach((fence, i) => {
    if (!inScope(fence, work)) return;
    const set = fenceTerms[i]!;
    const shared = [...set].filter((t) => workSet.has(t));

    const rejectedMention = fence.rejectedAlternatives.find((alt) => mentions(workTerms, alt));
    const statementTerms = terms(`${fence.title} ${fence.statement}`);
    const chosen = namedMembers(statementTerms);
    const isChosen = (m: string) => chosen.some((c) => sameTech(c.member, m));

    let kinMention: FenceMatch['kinMention'];
    let sameJob: FenceMatch['sameJob'];
    if (!rejectedMention) {
      for (const alt of fence.rejectedAlternatives) {
        for (const family of familiesOf(alt)) {
          const hit = workNamed.find((n) => n.family === family && !sameTech(n.member, alt) && !isChosen(n.member));
          if (hit) {
            kinMention = { mentioned: hit.member, rejected: alt, family: family.label };
            break;
          }
        }
        if (kinMention) break;
      }
    }
    if (!rejectedMention && !kinMention && shared.length >= 1) {
      for (const c of chosen) {
        const hit = workNamed.find((n) => n.family.group === c.family.group && n.family !== c.family && !isChosen(n.member));
        if (hit) {
          sameJob = { mentioned: hit.member, chosen: c.member, family: hit.family.label };
          break;
        }
      }
    }
    // One shared word is a coincidence, not a contradiction.
    if (!rejectedMention && !kinMention && !sameJob && shared.length < 2) return;

    const weight = (xs: Iterable<string>) => [...xs].reduce((sum, t) => sum + idf(t), 0);
    const denominator = Math.min(weight(set), weight(workSet)) || 1;
    const overlap = weight(shared) / denominator;

    const base = rejectedMention ? 0.6 : kinMention ? 0.55 : sameJob ? 0.4 : 0;
    const score = Math.min(1, base ? base + overlap * 0.4 : overlap);
    if (score < threshold) return;

    const top = shared.sort((a, b) => idf(b) - idf(a)).slice(0, 5);
    const reason = rejectedMention
      ? `Mentions "${rejectedMention}", which ${fence.key} considered and rejected`
      : kinMention
        ? `Mentions "${kinMention.mentioned}", ${kinMention.family} like "${kinMention.rejected}", which ${fence.key} considered and rejected`
        : sameJob
          ? `Proposes "${sameJob.mentioned}" (${sameJob.family}) where ${fence.key} settled on "${sameJob.chosen}"`
          : `Shares ${top.map((t) => `"${t}"`).join(', ')} with ${fence.key}`;
    matches.push({ fence, score: Math.round(score * 100) / 100, rejectedMention, kinMention, sameJob, sharedTerms: top, reason });
  });

  return matches.sort((a, b) => b.score - a.score).slice(0, options.limit ?? 5);
}
