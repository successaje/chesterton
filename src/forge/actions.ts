import { graphAvailable } from '../adapters/graph';
import { NotFound, ValidationFailed } from '../app/service';
import { describeCheck } from '../core/checks';
import { compileAssumption } from '../core/compile';
import { parseGitLog } from '../core/gitlog';
import type { Fence, FenceStatus } from '../core/types';
import { displayNames, jiraFacts, listProjectKeys, lookupIssues } from '../adapters/jira';
import { ensureMigrated } from '../storage/sql';
import { needsConsent } from './consent';
import { getService } from './context';

/**
 * Rovo actions. Each one is a tool that Chesterton's Rovo agent, any other
 * Rovo agent (through the reusable skill) and external MCP clients such as
 * Claude Code or Cursor (through rovo:mcp) can call.
 *
 * Actions return plain text first: agents reason over prose better than
 * over nested JSON. Structured data follows for clients that want it.
 */

/**
 * Rovo actions are invoked by a person, so Jira reads that *show* content
 * (titles, summaries) run as that person: an agent must never reveal a work
 * item the user cannot open. Assumption checks run as the app so that every
 * person sees the same verdict.
 */
const AS_USER = { asUser: true } as const;

/** The Forge invocation context. The calling person is `principal.accountId`. */
interface ActionContext {
  principal?: { accountId?: string };
  accountId?: string;
}

const callerOf = (context?: ActionContext) => context?.principal?.accountId ?? context?.accountId;

type Payload = Record<string, unknown> & { context?: { jira?: { issueKey?: string } } };

const STATUS_LABEL: Record<FenceStatus, string> = {
  standing: 'Standing',
  under_review: 'Under review',
  safe_to_remove: 'Safe to remove',
  superseded: 'Superseded',
  retired: 'Retired',
};

function str(payload: Payload, key: string): string {
  const v = payload[key];
  return typeof v === 'string' ? v.trim() : '';
}

function fenceSummary(f: Fence, owners?: Map<string, string>): string {
  const owner = owners?.get(f.ownerAccountId);
  const lines = [
    `${f.key} "${f.title}" (${STATUS_LABEL[f.status]})${owner ? `, owned by ${owner}` : ''}`,
    `Decided: ${f.statement}`,
    `Why: ${f.rationale}`,
  ];
  if (f.rejectedAlternatives.length) lines.push(`Rejected: ${f.rejectedAlternatives.join(', ')}`);
  for (const a of f.assumptions) {
    const how = a.check ? describeCheck(a.check) : a.tier === 'source' ? 'confirmed by a person until a source is connected' : 'confirmed by a person';
    const state = a.lastEvaluation ? `${a.lastEvaluation.state}: ${a.lastEvaluation.observed}` : 'not checked yet';
    lines.push(`Assumption (${a.role}) "${a.text}" [${how}] → ${state}`);
  }
  if (f.guards.length) {
    lines.push(
      `Guards: ${f.guards
        .map((g) => (g.type === 'path' ? `path ${g.glob}` : g.type === 'dependency' ? `dependency ${g.name}` : `${g.type} /${g.pattern}/`) + ` (${g.mode})`)
        .join('; ')}`,
    );
  }
  return lines.join('\n');
}

async function run<T>(fn: () => Promise<T>): Promise<T | { error: string; fields?: Record<string, string> }> {
  try {
    await ensureMigrated();
    return await fn();
  } catch (error) {
    if (needsConsent(error)) throw error;
    if (error instanceof ValidationFailed) {
      return { error: 'The decision could not be recorded', fields: Object.fromEntries(error.errors.map((e) => [e.field, e.message])) };
    }
    if (error instanceof NotFound) return { error: error.message };
    console.error('Action failed', error);
    return { error: error instanceof Error ? error.message : 'Something went wrong' };
  }
}

/** Why does this exist? Accepts a work item key, or a file path plus its `git log`. */
export async function why(payload: Payload) {
  return run(async () => {
    const service = getService();
    const subject = str(payload, 'subject') || payload.context?.jira?.issueKey || '';
    const commits = parseGitLog(str(payload, 'gitLog'));
    if (!subject && commits.length === 0) return { summary: 'Tell me which work item or file you are asking about.' };

    if (commits.length === 0 && /^[A-Z][A-Z0-9_]+-\d+$/i.test(subject)) {
      const [issue] = await lookupIssues([subject], AS_USER);
      // Say nothing about work the caller cannot open, not even its fences.
      if (!issue) return { summary: `I can't find ${subject.toUpperCase()}, or you don't have access to it.` };
      const { attached } = await service.forIssue(subject, { title: '' });
      const owners = await displayNames(attached.map((f) => f.ownerAccountId), AS_USER);
      const lines = attached.length
        ? [`${subject} is guarded by ${attached.length} fence${attached.length === 1 ? '' : 's'}:`, ...attached.map((f) => fenceSummary(f, owners))]
        : [`No fences are attached to ${subject}${issue ? ` ("${issue.summary}")` : ''}.`];
      return { summary: lines.join('\n\n'), fences: attached };
    }

    const trail = await service.explain(subject || 'this code', commits, (keys) => lookupIssues(keys, AS_USER));
    // Name each fence's owner, so the agent can say who to ask before changing it.
    const fenceOwners = new Map<string, string>();
    for (const e of trail.entries) if (e.kind === 'fence') {
      const f = await service.get(e.key).catch(() => null);
      if (f) fenceOwners.set(e.key, f.ownerAccountId);
    }
    const names = await displayNames([...fenceOwners.values()], AS_USER);
    const ownerOf = (key: string) => {
      const name = names.get(fenceOwners.get(key) ?? '');
      return name ? ` Owner: ${name}.` : '';
    };
    const lines = [
      trail.headline,
      ...trail.entries
        .slice(0, 8)
        .map((e) => `- [${e.kind}] ${e.key} "${e.title}": ${e.why}${e.kind === 'fence' ? ownerOf(e.key) : ''}${e.commits.length ? ` (commits ${e.commits.join(', ')})` : ''}`),
    ];
    for (const r of trail.reversals) lines.push(`- Removed before in "${r.revertedSubject}" and put back in ${r.revertCommit.slice(0, 7)} on ${r.date}.`);
    lines.push(`Risk of removing it: ${trail.risk}.`);
    return { summary: lines.join('\n'), trail };
  });
}

/** Does this planned work go against a decision? */
export async function checkWork(payload: Payload) {
  return run(async () => {
    const title = str(payload, 'title');
    if (!title) return { summary: 'Give me the title of the planned work.' };
    const matches = await getService().checkWork({ title, description: str(payload, 'description'), project: str(payload, 'project') || undefined });
    if (matches.length === 0) return { summary: 'No fences stand in the way of this work.', matches };
    return {
      summary: [`This may go against ${matches.length} fence${matches.length === 1 ? '' : 's'}:`, ...matches.map((m) => `${m.reason} (score ${m.score}).\n${fenceSummary(m.fence)}`)].join('\n\n'),
      matches: matches.map((m) => ({ key: m.fence.key, score: m.score, reason: m.reason })),
    };
  });
}

/** Does this diff remove, add or touch something a fence guards? */
export async function checkDiff(payload: Payload) {
  return run(async () => {
    const diff = str(payload, 'diff');
    if (!diff) return { summary: 'Send the unified diff (git diff output) to check.' };
    const report = await getService().checkDiff(diff, str(payload, 'repository') || undefined);
    if (report.hits.length === 0) return { summary: 'No fences touched. Go ahead.', blocked: false };
    const lines = [report.blocked ? `STOP: ${report.summary}.` : `${report.summary}.`];
    for (const h of report.hits) {
      lines.push(`- ${h.message}${h.line ? `\n  Line: ${h.line}` : ''}\n  Why the fence exists: ${h.fence.rationale}`);
    }
    if (report.blocked) lines.push('Do not make this change without the fence owner. Ask them, or propose superseding the fence.');
    return { summary: lines.join('\n'), blocked: report.blocked, hits: report.hits.map((h) => ({ key: h.fence.key, mode: h.mode, file: h.file, line: h.line })) };
  });
}

export async function listFences(payload: Payload) {
  return run(async () => {
    const status = str(payload, 'status') as FenceStatus | '';
    const fences = await getService().list(status ? [status] : undefined);
    if (fences.length === 0) return { summary: status ? `No fences are ${STATUS_LABEL[status] ?? status}.` : 'No fences yet.' };
    return { summary: fences.map((f) => `${f.key} "${f.title}" (${STATUS_LABEL[f.status]})`).join('\n'), fences: fences.map((f) => ({ key: f.key, title: f.title, status: f.status })) };
  });
}

export async function getFence(payload: Payload) {
  return run(async () => {
    const fence = await getService().get(str(payload, 'key'));
    return { summary: fenceSummary(fence), fence };
  });
}

export async function weather() {
  return run(async () => {
    const f = await getService().weather();
    const lines = [`Decision Weather for ${f.date}: ${f.headline}.`];
    for (const s of f.storms) lines.push(`Revisit ${s.key} "${s.title}".`);
    for (const c of f.clearings) lines.push(`${c.key} "${c.title}" is safe to remove.`);
    for (const d of f.due) lines.push(`Confirm "${d.assumption.text}" on ${d.fence.key}.`);
    return { summary: lines.join('\n'), forecast: { ...f, storms: f.storms.map((x) => x.key), clearings: f.clearings.map((x) => x.key) } };
  });
}

/** Records a decision from a conversation, compiling its assumption into a check when possible. */
export async function recordDecision(payload: Payload, context: ActionContext) {
  return run(async () => {
    const caller = callerOf(context);
    if (!caller) return { error: 'Only a signed-in person can record a decision' };
    const assumptionText = str(payload, 'assumption');
    const proposal = assumptionText ? compileAssumption(assumptionText, { projectKeys: await listProjectKeys(AS_USER), graph: graphAvailable() }) : null;
    const usable = proposal && proposal.tier === 'auto' && proposal.needsInput.length === 0;
    const issueKey = str(payload, 'issueKey') || payload.context?.jira?.issueKey || '';
    const service = getService();
    const fence = await service.create(
      {
        title: str(payload, 'title'),
        statement: str(payload, 'statement'),
        rationale: str(payload, 'rationale'),
        rejectedAlternatives: str(payload, 'rejected').split(',').map((s) => s.trim()).filter(Boolean),
        linkedIssues: issueKey ? [issueKey] : [],
        assumptions: proposal
          ? [
              usable
                ? { text: assumptionText, tier: 'auto', role: proposal.role, check: proposal.check }
                : { text: assumptionText, tier: proposal.tier === 'auto' ? 'manual' : proposal.tier, role: proposal.role, cadenceDays: 30 },
            ]
          : [],
      },
      caller,
      issueKey ? { kind: 'decision', issueKey } : { kind: 'manual' },
    );
    // Judge assumptions as the app (the organisation's view), not as this person.
    const evaluated = (await service.evaluate(fence.id, jiraFacts())).fence;
    const note = proposal
      ? usable
        ? `Chesterton will watch "${assumptionText}" automatically.`
        : `"${assumptionText}" will be confirmed by a person every 30 days. ${proposal.explanation}.`
      : 'Add an assumption so Chesterton knows when to reopen this decision.';
    return { summary: `Recorded ${evaluated.key} "${evaluated.title}". ${note}`, key: evaluated.key };
  });
}
