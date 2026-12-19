import Resolver from '@forge/resolver';
import { NotFound, ValidationFailed } from '../app/service';
import { describeCheck, evaluateCheck } from '../core/checks';
import { compileAssumption } from '../core/compile';
import type { Check, Confirmation, Fence, FenceEvent, FenceStatus } from '../core/types';
import type { FenceInput } from '../core/validate';
import { graphAvailable, graphRowCount } from '../adapters/graph';
import { displayNames, getWorkItemText, jiraFacts, listProjectKeys, lookupIssues } from '../adapters/jira';
import { GRAPH_QUERIES } from '../graph/queries';
import { ensureMigrated } from '../storage/sql';
import { needsConsent } from './consent';
import { getService, getSettings, saveSettings, type Settings } from './context';
import { seedDemo } from './demo';
import { onIssueEvent } from './triggers';
import { draftFor } from './incidents';
import { resetSample, getTour, isJiraAdmin, listProjects, runTourStep, saveTour, type TourStep } from './tour';

/**
 * Backend for the Custom UI. Every resolver returns a tagged result so the
 * UI can show field-level validation errors instead of a generic failure.
 */

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: { kind: 'validation' | 'not_found' | 'error'; message: string; fields?: Record<string, string> } };

interface Ctx {
  accountId?: string;
  moduleKey?: string;
  extension?: { issue?: { key?: string }; project?: { key?: string } };
}

type Handler<P, T> = (payload: P, context: Ctx) => Promise<T>;

function wrap<P, T>(fn: Handler<P, T>) {
  return async ({ payload, context }: { payload: P; context: Ctx }): Promise<Result<T>> => {
    try {
      await ensureMigrated();
      return { ok: true, data: await fn(payload ?? ({} as P), context) };
    } catch (error) {
      // Forge needs the person to allow access before the app can act as them.
      // Rethrow so the platform shows its "Allow access" prompt, then retries.
      if (needsConsent(error)) throw error;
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
const userFacts = (viewer?: string, fence?: Pick<Fence, 'ownerAccountId'>) => {
  // The graph hides what the viewer can't see, so an empty answer from someone
  // else is not evidence. Only the owner's view may record "no longer true".
  const trustEmpty = !!viewer && viewer === fence?.ownerAccountId;
  return jiraFacts(async (query, params) => {
    const rows = await graphRowCount(query, params);
    if (rows === 0 && !trustEmpty) throw new Error('Not confirmed from your view of the Teamwork Graph; the owner\'s next visit re-checks it');
    return rows;
  });
};

/** Facts for previews: everything as the viewer, so a preview reveals nothing they can't see. */
const previewFacts = () => jiraFacts(graphRowCount, { asUser: true });

const SETTINGS_MODULE = 'chesterton-settings';

const resolver = new Resolver();

/**
 * Display names for the people the UI shows: owners, confirmers, people a
 * check watches, and who did what in the history. Looked up as the viewer, so
 * nobody sees a name Jira would hide from them.
 */
async function peopleFor(fences: Fence[], events: Array<Pick<FenceEvent, 'actorAccountId'>> = []): Promise<Record<string, string>> {
  const ids = new Set<string>();
  for (const f of fences) {
    if (f.ownerAccountId) ids.add(f.ownerAccountId);
    for (const a of f.assumptions) {
      if (a.confirmerAccountId) ids.add(a.confirmerAccountId);
      if (a.check?.type === 'user_active') ids.add(a.check.accountId);
    }
  }
  for (const e of events) if (e.actorAccountId) ids.add(e.actorAccountId);
  const names = await displayNames([...ids], { asUser: true }).catch(() => new Map<string, string>());
  return Object.fromEntries(names);
}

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
    const refreshed = await Promise.all(attached.map((f) => service.evaluate(f.id, userFacts(context.accountId, f), {}, context.accountId)));
    return {
      issueKey,
      work,
      attached: refreshed.map((r) => ({ fence: r.fence, explanation: r.explanation })),
      contradictions,
      draft: attached.length === 0 ? await draftFor(issueKey, true).catch(() => null) : null,
      people: await peopleFor([...refreshed.map((r) => r.fence), ...contradictions.map((m) => m.fence)]),
    };
  }),
);

// ── Fences ─────────────────────────────────────────────────────────────────

resolver.define('listFences', wrap(async (p: { statuses?: FenceStatus[] }) => getService().list(p.statuses)));

resolver.define(
  'getFence',
  wrap(async (p: { id: string; refresh?: boolean }, context) => {
    const service = getService();
    const stored = await service.get(p.id);
    const fence = p.refresh
      ? (await service.evaluate(stored.id, userFacts(context.accountId, stored), {}, context.accountId)).fence
      : stored;
    const history = await service.history(fence.id);
    return { fence, ...history, people: await peopleFor([fence], history.events) };
  }),
);

resolver.define('createFence', wrap(async (p: { input: FenceInput; issueKey?: string }, context) => {
  const service = getService();
  const origin = p.issueKey ? ({ kind: 'decision', issueKey: p.issueKey } as const) : ({ kind: 'manual' } as const);
  const fence = await service.create(p.input, actor(context), origin);
  return (await service.evaluate(fence.id, userFacts(context.accountId, fence), {}, context.accountId)).fence;
}));

resolver.define('updateFence', wrap(async (p: { id: string; input: FenceInput }, context) => {
  const service = getService();
  const fence = await service.update(p.id, p.input, actor(context));
  return (await service.evaluate(fence.id, userFacts(context.accountId, fence), {}, context.accountId)).fence;
}));

resolver.define('linkFence', wrap(async (p: { id: string; issueKey: string }, context) => getService().link(p.id, p.issueKey, actor(context))));

resolver.define(
  'confirmAssumption',
  wrap(async (p: { id: string; assumptionId: string; answer: Confirmation['answer']; note?: string }, context) =>
    (await getService().confirm(p.id, p.assumptionId, p.answer, actor(context), userFacts(context.accountId), p.note)).fence,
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
    compileAssumption(p.text ?? '', { projectKeys: await listProjectKeys({ asUser: true }), mentions: p.mentions, graph: graphAvailable() }),
  ),
);

/** Live preview of a check before it is saved: "currently 4 of 5 ✓". */
resolver.define(
  'previewCheck',
  wrap(async (p: { check: Check }) => ({ description: describeCheck(p.check), evaluation: await evaluateCheck(p.check, previewFacts()) })),
);

resolver.define('graphQueries', wrap(async () => ({ available: graphAvailable(), queries: GRAPH_QUERIES.map(({ cypher: _c, ...q }) => q) })));

// ── Overview, export, settings ─────────────────────────────────────────────

resolver.define(
  'overview',
  wrap(async () => {
    const service = getService();
    const [weather, fences] = await Promise.all([service.weather(), service.list()]);
    return { weather, fences, people: await peopleFor(fences) };
  }),
);

resolver.define('exportForRepository', wrap(async (p: { repository?: string }) => getService().exportForRepository(p.repository)));

resolver.define('lookupIssues', wrap(async (p: { keys: string[] }) => lookupIssues(p.keys ?? [], { asUser: true })));

resolver.define('getSettings', wrap(async () => getSettings()));

resolver.define(
  'saveSettings',
  wrap(async (p: Partial<Settings>, context) => {
    // All modules share this resolver; only the admin page may change settings.
    if (context.moduleKey !== SETTINGS_MODULE) throw new Error('Settings can only be changed from the Chesterton admin page');
    return saveSettings(p);
  }),
);

// ── Guided tour (first run) ────────────────────────────────────────────────

const ADMIN_ONLY = 'Only a Jira admin can set up the sample workspace';

resolver.define(
  'setup',
  wrap(async () => {
    const [isAdmin, tour] = await Promise.all([isJiraAdmin(), getTour()]);
    return { isAdmin, projects: isAdmin && !tour ? await listProjects() : [], tour };
  }),
);

resolver.define(
  'seedDemo',
  wrap(async (p: { projectKey: string }, context) => {
    // Creates work items and fences for the whole site, so admins only.
    if (!(await isJiraAdmin())) throw new Error(ADMIN_ONLY);
    const result = await seedDemo(p.projectKey, actor(context));
    await saveTour({ project: p.projectKey.trim().toUpperCase(), issues: result.issues, fences: result.fences, createdAt: new Date().toISOString(), steps: {} });
    return result;
  }),
);

const TOUR_STEPS: TourStep[] = ['contradiction', 'wakeUp', 'clear'];

/** Jira search catches up with new work items within seconds; wait a little for it. */
async function searchSees(jql: string, atLeast: number, seconds: number): Promise<void> {
  const facts = jiraFacts();
  for (let i = 0; i < seconds; i++) {
    if ((await facts.countIssues(jql)) >= atLeast) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

resolver.define(
  'tourStep',
  wrap(async (p: { step: TourStep }) => {
    if (!TOUR_STEPS.includes(p.step)) throw new Error('Unknown tour step');
    const tour = await getTour();
    if (!tour) throw new Error('Load the sample workspace first');
    if (tour.steps[p.step]) return tour;
    const issueKey = await runTourStep(tour, p.step);
    // Jira doesn't send the app events for changes the app made (the trigger
    // ignores self-generated events), so handle this one here, as the trigger would.
    if (p.step === 'wakeUp') await searchSees(`project = ${tour.project} AND labels = mobile-client`, 3, 5);
    await onIssueEvent({ eventType: p.step === 'clear' ? 'avi:jira:updated:issue' : 'avi:jira:created:issue', issue: { key: issueKey } });
    return saveTour({ ...tour, steps: { ...tour.steps, [p.step]: issueKey } });
  }),
);

/**
 * After a tour step, the page asks again a few times. Jira search can take a
 * while to see a new work item, so re-check the fences that step affects
 * (as an update, so nothing comments twice), then return the fresh overview.
 */
resolver.define(
  'tourRecheck',
  wrap(async () => {
    const tour = await getTour();
    for (const step of TOUR_STEPS) {
      const issueKey = tour?.steps[step];
      if (issueKey && step !== 'contradiction') await onIssueEvent({ eventType: 'avi:jira:updated:issue', issue: { key: issueKey } });
    }
    const service = getService();
    const [weather, fences] = await Promise.all([service.weather(), service.list()]);
    return { weather, fences, people: await peopleFor(fences) };
  }),
);

resolver.define(
  'resetTour',
  wrap(async () => {
    if (!(await isJiraAdmin())) throw new Error(ADMIN_ONLY);
    const tour = await getTour();
    if (!tour) throw new Error('There is no sample workspace to remove');
    return resetSample(tour, (keys) => getService().deleteSample(keys));
  }),
);

resolver.define(
  'dismissTour',
  wrap(async () => {
    const tour = await getTour();
    return tour ? saveTour({ ...tour, dismissed: true }) : null;
  }),
);

export const handler = resolver.getDefinitions();
