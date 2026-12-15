import Resolver from '@forge/resolver';
import { NotFound, ValidationFailed } from '../app/service';
import { describeCheck, evaluateCheck } from '../core/checks';
import { compileAssumption } from '../core/compile';
import type { Check, Confirmation, FenceStatus } from '../core/types';
import type { FenceInput } from '../core/validate';
import { graphAvailable, graphRowCount } from '../adapters/graph';
import { getWorkItemText, jiraFacts, listProjectKeys, lookupIssues } from '../adapters/jira';
import { GRAPH_QUERIES } from '../graph/queries';
import { ensureMigrated } from '../storage/sql';
import { getService, getSettings, saveSettings, type Settings } from './context';
import { seedDemo } from './demo';

/**
 * Backend for the Custom UI. Every resolver returns a tagged result so the
 * UI can show field-level validation errors instead of a generic failure.
 */

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { kind: 'validation' | 'not_found' | 'error'; message: string; fields?: Record<string, string> } };

interface Ctx {
  accountId?: string;
  extension?: { issue?: { key?: string }; project?: { key?: string } };
}

type Handler<P, T> = (payload: P, context: Ctx) => Promise<T>;

function wrap<P, T>(fn: Handler<P, T>) {
  return async ({ payload, context }: { payload: P; context: Ctx }): Promise<Result<T>> => {
    try {
      await ensureMigrated();
      return { ok: true, data: await fn(payload ?? ({} as P), context) };
    } catch (error) {
      if (error instanceof ValidationFailed) {
        return {
          ok: false,
          error: { kind: 'validation', message: 'Some fields need attention', fields: Object.fromEntries(error.errors.map((e) => [e.field, e.message])) },
        };
      }
      if (error instanceof NotFound) return { ok: false, error: { kind: 'not_found', message: error.message } };
      console.error('Resolver failed', error);
      return { ok: false, error: { kind: 'error', message: error instanceof Error ? error.message : 'Something went wrong' } };
    }
  };
}

function actor(context: Ctx): string {
  if (!context.accountId) throw new Error('No signed-in user');
  return context.accountId;
}

/**
 * Facts for re-checking a fence while someone looks at it. Jira facts are read
 * as the app, so a viewer who cannot open a linked work item never records it
 * as "gone" (and every viewer sees the same truth). Teamwork Graph can only run
 * as a user, so graph checks use the viewer: see docs/teamwork-graph.md.
 */
const userFacts = () => jiraFacts(graphRowCount);

const resolver = new Resolver();

// ── Issue panel ────────────────────────────────────────────────────────────

resolver.define(
  'issuePanel',
  wrap(async (_: Record<string, never>, context) => {
    const issueKey = context.extension?.issue?.key;
    if (!issueKey) throw new Error('This panel only works on a work item');
    const work = await getWorkItemText(issueKey, { asUser: true });
    const service = getService();
    const { attached, contradictions } = await service.forIssue(issueKey, {
      title: work?.title ?? '',
      description: work?.description,
      project: work?.project,
      components: work?.components,
      labels: work?.labels,
    });
    // Refresh attached fences as the viewer, so Teamwork Graph checks stay current.
    const refreshed = await Promise.all(attached.map((f) => service.evaluate(f.id, userFacts(), {}, context.accountId)));
    return {
      issueKey,
      work,
      attached: refreshed.map((r) => ({ fence: r.fence, explanation: r.explanation })),
      contradictions,
    };
  }),
);

// ── Fences ─────────────────────────────────────────────────────────────────

resolver.define('listFences', wrap(async (p: { statuses?: FenceStatus[] }) => getService().list(p.statuses)));

resolver.define(
  'getFence',
  wrap(async (p: { id: string; refresh?: boolean }, context) => {
    const service = getService();
    const fence = p.refresh
      ? (await service.evaluate(p.id, userFacts(), {}, context.accountId)).fence
      : await service.get(p.id);
    const history = await service.history(fence.id);
    return { fence, ...history };
  }),
);

resolver.define('createFence', wrap(async (p: { input: FenceInput; issueKey?: string }, context) => {
  const service = getService();
  const origin = p.issueKey ? ({ kind: 'decision', issueKey: p.issueKey } as const) : ({ kind: 'manual' } as const);
  const fence = await service.create(p.input, actor(context), origin);
  return (await service.evaluate(fence.id, userFacts(), {}, context.accountId)).fence;
}));

resolver.define('updateFence', wrap(async (p: { id: string; input: FenceInput }, context) => {
  const service = getService();
  const fence = await service.update(p.id, p.input, actor(context));
  return (await service.evaluate(fence.id, userFacts(), {}, context.accountId)).fence;
}));

resolver.define('linkFence', wrap(async (p: { id: string; issueKey: string }, context) => getService().link(p.id, p.issueKey, actor(context))));

resolver.define(
  'confirmAssumption',
  wrap(async (p: { id: string; assumptionId: string; answer: Confirmation['answer']; note?: string }, context) =>
    (await getService().confirm(p.id, p.assumptionId, p.answer, actor(context), userFacts(), p.note)).fence,
  ),
);

resolver.define('retireFence', wrap(async (p: { id: string; reason: string }, context) => getService().retire(p.id, actor(context), p.reason)));

resolver.define(
  'supersedeFence',
  wrap(async (p: { id: string; by: string }, context) => getService().supersede(p.id, p.by, actor(context))),
);

resolver.define(
  'recordOverride',
  wrap(async (p: { id: string; where: string; reason: string }, context) => getService().recordOverride(p.id, actor(context), p.where, p.reason)),
);

// ── Assumptions ────────────────────────────────────────────────────────────

resolver.define(
  'compileAssumption',
  wrap(async (p: { text: string; mentions?: Array<{ accountId: string; displayName: string }> }) =>
    compileAssumption(p.text ?? '', { projectKeys: await listProjectKeys({ asUser: true }), mentions: p.mentions }),
  ),
);

/** Live preview of a check before it is saved: "currently 4 of 5 ✓". */
resolver.define(
  'previewCheck',
  wrap(async (p: { check: Check }) => ({ description: describeCheck(p.check), evaluation: await evaluateCheck(p.check, userFacts()) })),
);

resolver.define('graphQueries', wrap(async () => ({ available: graphAvailable(), queries: GRAPH_QUERIES.map(({ cypher: _c, ...q }) => q) })));

// ── Overview, export, settings ─────────────────────────────────────────────

resolver.define(
  'overview',
  wrap(async () => {
    const service = getService();
    const [weather, fences] = await Promise.all([service.weather(), service.list()]);
    return { weather, fences };
  }),
);

resolver.define('exportForRepository', wrap(async (p: { repository?: string }) => getService().exportForRepository(p.repository)));

resolver.define('lookupIssues', wrap(async (p: { keys: string[] }) => lookupIssues(p.keys ?? [], { asUser: true })));

resolver.define('getSettings', wrap(async () => getSettings()));

resolver.define('saveSettings', wrap(async (p: Partial<Settings>) => saveSettings(p)));

resolver.define('seedDemo', wrap(async (p: { projectKey: string }, context) => seedDemo(p.projectKey, actor(context))));

export const handler = resolver.getDefinitions();
