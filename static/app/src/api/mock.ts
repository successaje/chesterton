/**
 * Local preview backend. Lets every screen run in a plain browser
 * (`npm run dev`, or `?mock` inside an iframe) with realistic data, using the
 * same engine as the Forge app: the compiler, matcher, weather and status rules.
 */
import { compileAssumption } from '../../../../src/core/compile';
import { describeCheck, evaluateCheck, type FactProvider } from '../../../../src/core/checks';
import { incidentDraft } from '../../../../src/core/incident';
import { findContradictions } from '../../../../src/core/matcher';
import { evaluateFence } from '../../../../src/core/status';
import { forecast } from '../../../../src/core/weather';
import type { Fence, FenceEvent } from '../../../../src/core/types';
import type { FenceInput } from '../../../../src/core/validate';
import type { Api, ApiName, Result, Settings, TourState } from './types';

const NOW = new Date();
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString().slice(0, 10);

/** Live facts for the preview workspace. Edit these to see fences wake up. */
const world = {
  issues: {
    'INC-231': 'indeterminate',
    'OPS-77': 'done',
    'SHOP-88': 'done',
    'SHOP-142': 'new',
    'FIN-12': 'indeterminate',
  } as Record<string, 'new' | 'indeterminate' | 'done'>,
  counts: {
    'project = MOB AND labels = mobile-client': 3,
    // A new fence's check in the preview: two mobile clients today, so it holds.
    'project = MOB': 2,
    'project = SHOP AND type = Incident AND created >= -90d AND text ~ "payment"': 1,
  } as Record<string, number>,
  users: { 'acc-priya': true, 'acc-sam': true, 'acc-lee': false } as Record<string, boolean>,
};

const facts: FactProvider = {
  now: () => new Date(),
  countIssues: async (jql) => world.counts[jql] ?? 0,
  getIssueStatusCategory: async (key) => world.issues[key] ?? null,
  isUserActive: async (id) => (id in world.users ? world.users[id]! : null),
  graphRowCount: async (query) => (query === 'team_owns_component' ? 1 : 0),
};

let seq = 0;
const id = () => `mock-${++seq}`;

function fence(partial: Partial<Fence> & Pick<Fence, 'title' | 'statement' | 'rationale'>): Fence {
  const n = ++seq;
  return {
    id: `f-${n}`,
    key: `FENCE-${n}`,
    rejectedAlternatives: [],
    status: 'standing',
    ownerAccountId: 'acc-priya',
    origin: { kind: 'manual' },
    scope: {},
    guards: [],
    assumptions: [],
    linkedIssues: [],
    createdAt: daysAgo(120),
    updatedAt: daysAgo(3),
    ...partial,
  };
}

seq = 0;
let fences: Fence[] = [
  fence({
    title: 'Keep the payment retry loop',
    statement: 'Payment calls from checkout retry three times with exponential backoff.',
    rationale: 'INC-231: a single failed call to the payment provider dropped 4% of orders on Black Friday.',
    rejectedAlternatives: ['single attempt', 'remove retry'],
    origin: { kind: 'incident', issueKey: 'INC-231' },
    linkedIssues: ['INC-231', 'SHOP-88'],
    guards: [{ type: 'removal', pattern: 'withRetry', glob: 'src/checkout/**', mode: 'block' }],
    assumptions: [
      { id: 'a1', text: "The provider's timeout bug (tracked in INC-231) is not fixed yet", tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'INC-231', expect: 'open' } },
      { id: 'a2', text: 'The payment provider still offers no uptime guarantee', tier: 'source', role: 'reason', cadenceDays: 30, lastConfirmation: { at: daysAgo(12), answer: 'still_true', byAccountId: 'acc-sam' } },
    ],
    createdAt: daysAgo(287),
  }),
  fence({
    title: 'Postgres is the only store for order data',
    statement: 'Orders and sessions live in Postgres. No document databases in the checkout path.',
    rationale: 'Refunds and reconciliation need multi-row transactions. Two stores meant two sources of truth in 2025.',
    rejectedAlternatives: ['MongoDB', 'DynamoDB', 'document store'],
    scope: { projects: ['SHOP'] },
    guards: [
      { type: 'dependency', name: 'mongodb', mode: 'warn' },
      { type: 'dependency', name: 'mongoose', mode: 'warn' },
    ],
    assumptions: [
      { id: 'b1', text: `Until the database licence review on ${inDays(106)}`, tier: 'auto', role: 'condition', check: { type: 'date', op: 'before', date: inDays(106) } },
      { id: 'b2', text: 'Team Payments owns checkout-service', tier: 'auto', role: 'condition', check: { type: 'graph', query: 'team_owns_component', params: { team: 'Payments', component: 'checkout-service' }, expect: 'non_empty', description: 'Payments still owns checkout-service (Teamwork Graph)' } },
    ],
    createdAt: daysAgo(400),
  }),
  fence({
    title: 'REST for the mobile API',
    statement: 'The mobile API stays REST while we have fewer than three mobile clients.',
    rationale: 'GraphQL would add a gateway, schema reviews and caching work that two clients do not justify.',
    rejectedAlternatives: ['GraphQL'],
    ownerAccountId: 'acc-sam',
    origin: { kind: 'decision', issueKey: 'ARCH-14' },
    linkedIssues: ['ARCH-14'],
    assumptions: [
      { id: 'c1', text: 'Fewer than three mobile clients', tier: 'auto', role: 'condition', check: { type: 'jql_count', jql: 'project = MOB AND labels = mobile-client', op: '<', value: 3 } },
    ],
    createdAt: daysAgo(240),
  }),
  fence({
    title: 'Keep the 2am CSV export on the legacy cron',
    statement: 'The nightly CSV export keeps running from the legacy cron server.',
    rationale: 'OPS-77: finance reconciliation imports the file at 2:30am.',
    origin: { kind: 'incident', issueKey: 'OPS-77' },
    linkedIssues: ['OPS-77'],
    guards: [{ type: 'path', glob: 'ops/cron/nightly-export*', mode: 'block' }],
    assumptions: [
      { id: 'd1', text: 'OPS-77 is still open: finance still depends on the file', tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'OPS-77', expect: 'open' } },
    ],
    createdAt: daysAgo(510),
  }),
  fence({
    title: 'Refunds over $500 need a second approver',
    statement: 'Support agents cannot issue refunds above $500 without a team lead approving.',
    rationale: 'Refund fraud in Q2 2026 cost $38k, all through single-approver refunds over $500.',
    rejectedAlternatives: ['auto-approve refunds', 'single approver'],
    ownerAccountId: 'acc-lee',
    assumptions: [
      { id: 'e1', text: 'Refund fraud is still above 0.5% of refund volume', tier: 'source', role: 'reason', cadenceDays: 30, lastConfirmation: { at: daysAgo(34), answer: 'still_true' } },
      { id: 'e2', text: 'Lee still owns the refunds policy', tier: 'auto', role: 'condition', check: { type: 'user_active', accountId: 'acc-lee', displayName: 'Lee' } },
    ],
    createdAt: daysAgo(160),
  }),
  fence({
    title: 'Feature flags expire after 90 days',
    statement: 'Every feature flag is removed or made permanent within 90 days of launch.',
    rationale: 'In 2025, 340 stale flags made checkout behaviour impossible to reason about.',
    rejectedAlternatives: ['permanent flags', 'flag debt sprints'],
    assumptions: [{ id: 'f1', text: 'The platform team has capacity to clean up flags', tier: 'manual', role: 'condition', cadenceDays: 30, lastConfirmation: { at: daysAgo(9), answer: 'still_true' } }],
    createdAt: daysAgo(90),
  }),
  fence({
    title: 'Replace the in-house rate limiter',
    statement: 'Use the gateway rate limiter instead of our own middleware.',
    rationale: 'Our limiter had three outages in 2024.',
    status: 'superseded',
    supersededBy: 'FENCE-2',
    createdAt: daysAgo(700),
  }),
];

const events: FenceEvent[] = [];
function log(fenceId: string, type: FenceEvent['type'], data: Record<string, unknown>, at = new Date().toISOString(), actor: string | undefined = 'demo-user') {
  events.push({ id: id(), fenceId, type, actorAccountId: actor, at, data, prevHash: '0'.repeat(64), hash: Math.random().toString(16).slice(2).padEnd(64, '0') });
}
for (const f of fences) log(f.id, 'created', { key: f.key, title: f.title }, f.createdAt, f.ownerAccountId);
log('f-1', 'contradiction_flagged', { where: 'SHOP-131', reason: 'Mentions "remove retry", which FENCE-1 considered and rejected', score: 0.82 }, daysAgo(40), undefined);
log('f-1', 'override', { where: 'SHOP-131', reason: 'Only for the sandbox provider' }, daysAgo(39), 'acc-sam');
log('f-1', 'confirmed', { assumptionId: 'a2', assumption: 'The payment provider still offers no uptime guarantee', answer: 'still_true' }, daysAgo(12), 'acc-sam');

/**
 * `?empty` starts the preview as a freshly installed site: no fences until an
 * admin loads the sample workspace, then the tour steps change the world.
 */
const startEmpty = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('empty');
const sample = fences;
let tour: TourState | null = null;
// In ?empty mode the site has no projects at first; the next look finds one,
// as if the admin had just created it in Jira.
let setupLooks = 0;
if (startEmpty) {
  fences = [];
  world.counts['project = MOB AND labels = mobile-client'] = 2;
  world.issues['OPS-77'] = 'indeterminate';
}

let settings: Settings = { commentOnContradiction: true, commentOnStatusChange: true, contradictionThreshold: 0.6, suggestFromIncidents: true };
let ready: Promise<void> | undefined;

async function refreshAll(): Promise<void> {
  const next: Fence[] = [];
  for (const f of fences) {
    if (f.status === 'superseded' || f.status === 'retired') {
      next.push(f);
      continue;
    }
    const r = await evaluateFence(f, facts);
    if (r.changed) log(f.id, 'status_changed', { from: r.previousStatus, to: r.status, explanation: r.explanation });
    next.push(r.fence);
  }
  fences = next;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const find = (idOrKey: string) => fences.find((f) => f.id === idOrKey || f.key.toLowerCase() === idOrKey.toLowerCase());

function fromInput(input: FenceInput, base: Partial<Fence> = {}): Fence {
  return {
    ...(base as Fence),
    title: input.title.trim(),
    statement: input.statement.trim(),
    rationale: input.rationale.trim(),
    rejectedAlternatives: (input.rejectedAlternatives ?? []).map((s) => s.trim()).filter(Boolean),
    scope: input.scope ?? {},
    guards: input.guards ?? [],
    assumptions: (input.assumptions ?? []).map((a) => ({ ...a, id: a.id ?? id() })),
    linkedIssues: (input.linkedIssues ?? []).map((k) => k.toUpperCase()),
    updatedAt: new Date().toISOString(),
  };
}

function validation(input: FenceInput): Record<string, string> | null {
  const fields: Record<string, string> = {};
  if (!input.title.trim()) fields.title = 'Title is required';
  if (!input.statement.trim()) fields.statement = 'What was decided is required';
  if (!input.rationale.trim()) fields.rationale = 'Why is required';
  return Object.keys(fields).length ? fields : null;
}

type Handlers = { [N in ApiName]: (p: Api[N][0]) => Promise<Api[N][1]> };

const handlers: Handlers = {
  async issuePanel() {
    const params = new URLSearchParams(window.location.search);
    const issueKey = params.get('issue') ?? 'SHOP-142';
    // ?issue=INC-307: a closed incident with a fix and no fence yet, so Chesterton offers one.
    if (issueKey === 'INC-307') {
      const facts = {
        key: 'INC-307',
        title: 'Search returned stale prices for 40 minutes after a deploy',
        issueType: 'Incident',
        labels: [],
        done: true,
        links: [{ key: 'SHOP-188', title: 'Purge the price cache on every deploy', relation: 'is fixed by', done: true }],
      };
      const work = { key: facts.key, title: facts.title, description: '', project: 'INC', components: [], labels: [], issueType: 'Incident' };
      const attached = fences.filter((f) => f.linkedIssues.includes(issueKey));
      return { issueKey, work, attached: attached.map((fence) => ({ fence, explanation: '' })), contradictions: [], draft: attached.length ? null : incidentDraft(facts) };
    }
    const work =
      issueKey === 'INC-231'
        ? { key: 'INC-231', title: 'Checkout dropped 4% of orders when the payment provider timed out', description: '', project: 'INC', components: [], labels: ['incident'], issueType: 'Incident' }
        : { key: issueKey, title: 'Move user sessions to MongoDB', description: 'Sessions are slow to read from Postgres. A document store would be simpler.', project: 'SHOP', components: ['sessions'], labels: [], issueType: 'Story' };
    const live = fences.filter((f) => ['standing', 'under_review', 'safe_to_remove'].includes(f.status));
    const attached = live.filter((f) => f.linkedIssues.includes(issueKey) || (f.origin.kind !== 'manual' && 'issueKey' in f.origin && f.origin.issueKey === issueKey));
    const contradictions = findContradictions(work, live.filter((f) => !attached.includes(f)));
    return { issueKey, work, attached: attached.map((fence) => ({ fence, explanation: '' })), contradictions };
  },
  async overview() {
    return { weather: forecast(fences, new Date()), fences };
  },
  async listFences(p) {
    return p.statuses ? fences.filter((f) => p.statuses!.includes(f.status)) : fences;
  },
  async getFence(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    return { fence: f, events: events.filter((e) => e.fenceId === f.id), intact: true };
  },
  async createFence(p) {
    const fields = validation(p.input);
    if (fields) throw invalid(fields);
    const n = Math.max(...fences.map((f) => Number(f.key.split('-')[1]))) + 1;
    const now = new Date().toISOString();
    const created = fromInput(p.input, { id: `f-${n}`, key: `FENCE-${n}`, status: 'standing', ownerAccountId: 'demo-user', origin: p.issueKey ? { kind: 'decision', issueKey: p.issueKey } : { kind: 'manual' }, createdAt: now });
    const evaluated = (await evaluateFence(created, facts)).fence;
    fences = [...fences, evaluated];
    log(evaluated.id, 'created', { key: evaluated.key, title: evaluated.title });
    return evaluated;
  },
  async updateFence(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    const fields = validation(p.input);
    if (fields) throw invalid(fields);
    const updated = (await evaluateFence(fromInput(p.input, f), facts)).fence;
    fences = fences.map((x) => (x.id === f.id ? updated : x));
    log(f.id, 'updated', { title: updated.title });
    return updated;
  },
  async linkFence(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    const key = p.issueKey.toUpperCase();
    const updated = { ...f, linkedIssues: [...new Set([...f.linkedIssues, key])] };
    fences = fences.map((x) => (x.id === f.id ? updated : x));
    log(f.id, 'updated', { linked: key });
    return updated;
  },
  async confirmAssumption(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    const withAnswer: Fence = {
      ...f,
      assumptions: f.assumptions.map((a) => (a.id === p.assumptionId ? { ...a, lastConfirmation: { at: new Date().toISOString(), answer: p.answer, byAccountId: 'demo-user', note: p.note } } : a)),
    };
    const r = await evaluateFence(withAnswer, facts);
    fences = fences.map((x) => (x.id === f.id ? r.fence : x));
    log(f.id, 'confirmed', { assumptionId: p.assumptionId, answer: p.answer, note: p.note });
    if (r.changed) log(f.id, 'status_changed', { from: r.previousStatus, to: r.status, explanation: r.explanation });
    return r.fence;
  },
  async retireFence(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    if (!p.reason.trim()) throw invalid({ reason: 'Say why the fence is coming down' });
    const updated: Fence = { ...f, status: 'retired', updatedAt: new Date().toISOString() };
    fences = fences.map((x) => (x.id === f.id ? updated : x));
    log(f.id, 'status_changed', { from: f.status, to: 'retired', reason: p.reason });
    return updated;
  },
  async supersedeFence(p) {
    const f = find(p.id);
    const by = find(p.by);
    if (!f || !by) throw notFound(p.by);
    const updated: Fence = { ...f, status: 'superseded', supersededBy: by.key };
    fences = fences.map((x) => (x.id === f.id ? updated : x));
    log(f.id, 'status_changed', { from: f.status, to: 'superseded', supersededBy: by.key });
    return updated;
  },
  async recordOverride(p) {
    const f = find(p.id);
    if (!f) throw notFound(p.id);
    if (!p.reason.trim()) throw invalid({ reason: 'Say why you are going ahead' });
    log(f.id, 'override', { where: p.where, reason: p.reason });
    return events.at(-1)!;
  },
  async compileAssumption(p) {
    return compileAssumption(p.text, { projectKeys: ['SHOP', 'MOB', 'INC', 'OPS', 'FIN', 'ARCH'], mentions: [{ accountId: 'acc-priya', displayName: 'Priya' }] });
  },
  async previewCheck(p) {
    return { description: describeCheck(p.check), evaluation: await evaluateCheck(p.check, facts) };
  },
  async graphQueries() {
    return {
      available: true,
      queries: [
        { name: 'team_owns_component', description: 'A team still owns a Compass component', params: [{ key: 'team', label: 'Team name', example: 'Payments' }, { key: 'component', label: 'Component name', example: 'checkout-service' }], scopes: [] },
        { name: 'user_in_team', description: 'A person is still a member of a team', params: [{ key: 'user', label: 'Person (account ID)', example: '5b10ac8d82e05b22cc7d4ef5' }, { key: 'team', label: 'Team name', example: 'Platform' }], scopes: [] },
      ],
    };
  },
  async exportForRepository() {
    return { version: 1, exportedAt: new Date().toISOString(), fences: fences.filter((f) => f.guards.length).map(({ key, title, statement, rationale, status, guards }) => ({ key, title, statement, rationale, status, guards, scope: {} })) };
  },
  async getSettings() {
    return settings;
  },
  async saveSettings(p) {
    settings = { ...settings, ...p };
    return settings;
  },
  async setup() {
    return { isAdmin: true, projects: startEmpty && !tour && setupLooks++ === 0 ? [] : [{ key: 'SHOP', name: 'Shop' }, { key: 'MOB', name: 'Mobile' }], tour };
  },
  async tourStep(p) {
    if (!tour) throw new Error('Load the sample workspace first');
    await delay(600);
    if (p.step === 'wakeUp') world.counts['project = MOB AND labels = mobile-client'] = 3;
    if (p.step === 'clear') world.issues['OPS-77'] = 'done';
    await refreshAll();
    const touched = { contradiction: 'SHOP-143', wakeUp: 'MOB-9', clear: 'OPS-77' }[p.step];
    tour = { ...tour, steps: { ...tour.steps, [p.step]: touched } };
    return tour;
  },
  async tourRecheck() {
    await refreshAll();
    return { weather: forecast(fences, new Date()), fences };
  },
  async resetTour() {
    if (!tour) throw new Error('There is no sample workspace to remove');
    await delay(800);
    const deletedFences = tour.fences;
    fences = fences.filter((f) => !deletedFences.includes(f.key));
    tour = null;
    return { deletedIssues: ['SHOP-1', 'SHOP-2', 'SHOP-3', 'SHOP-4'], retiredIssues: [], deletedFences };
  },
  async dismissTour() {
    tour = tour ? { ...tour, dismissed: true } : null;
    return tour;
  },
  async seedDemo(p) {
    await delay(900);
    if (startEmpty) {
      fences = sample;
      await refreshAll();
    }
    tour = { project: p.projectKey, issues: { incident: 'INC-231', mobile1: 'MOB-1', mobile2: 'MOB-2', dataTeam: 'OPS-77' }, fences: fences.slice(0, 5).map((f) => f.key), createdAt: new Date().toISOString(), steps: {} };
    return {
      issues: { incident: `${p.projectKey}-1`, mobile1: `${p.projectKey}-2`, mobile2: `${p.projectKey}-3`, dataTeam: `${p.projectKey}-4` },
      fences: ['FENCE-8', 'FENCE-9', 'FENCE-10', 'FENCE-11', 'FENCE-12'],
      tryThis: [
        `Create a work item in ${p.projectKey} called "Move user sessions to MongoDB". Chesterton comments with the precedent.`,
        `Add the label mobile-client to any other work item in ${p.projectKey}. "REST for the mobile API" goes under review.`,
        `Move ${p.projectKey}-4 to Done. "Keep the 2am CSV export" becomes safe to remove.`,
      ],
    };
  },
};

class MockError extends Error {
  constructor(public readonly result: Result<never>) {
    super('mock');
  }
}
const notFound = (what: string) => new MockError({ ok: false, error: { kind: 'not_found', message: `Fence ${what} not found` } });
const invalid = (fields: Record<string, string>) => new MockError({ ok: false, error: { kind: 'validation', message: 'Some fields need attention', fields } });

export async function mockCall<N extends ApiName>(name: N, payload: Api[N][0]): Promise<Result<Api[N][1]>> {
  ready ??= refreshAll();
  await ready;
  await delay(name === 'previewCheck' || name === 'compileAssumption' ? 120 : 260);
  try {
    const handler = handlers[name] as (p: Api[N][0]) => Promise<Api[N][1]>;
    return { ok: true, data: await handler(payload) };
  } catch (error) {
    if (error instanceof MockError) return error.result as Result<Api[N][1]>;
    return { ok: false, error: { kind: 'error', message: error instanceof Error ? error.message : 'Mock failure' } };
  }
}
