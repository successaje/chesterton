import api, { route } from '@forge/api';
import { jiraFacts } from '../adapters/jira';
import type { FenceInput } from '../core/validate';
import { getService } from './context';

/**
 * Demo data for judges and first-time users. Creates a handful of work items
 * in a project the user picks, then fences that point at them, so every part
 * of Chesterton can be tried within a minute:
 *
 * - add a third `mobile-client` work item → FENCE "REST for the mobile API" goes under review,
 * - close the data-team dependency → the cron fence becomes safe to remove,
 * - create "Move sessions to MongoDB" → Chesterton comments with the precedent.
 */

interface Created {
  key: string;
}

async function issueTypeId(projectKey: string): Promise<string> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Could not read work types for ${projectKey} (${res.status})`);
  const data = (await res.json()) as { issueTypes?: Array<{ id: string; name: string; subtask?: boolean }>; values?: Array<{ id: string; name: string; subtask?: boolean }> };
  const types = (data.issueTypes ?? data.values ?? []).filter((t) => !t.subtask);
  const preferred = types.find((t) => /^task$/i.test(t.name)) ?? types[0];
  if (!preferred) throw new Error(`${projectKey} has no work types Chesterton can use`);
  return preferred.id;
}

async function createIssue(projectKey: string, typeId: string, summary: string, labels: string[], description: string): Promise<string> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: projectKey },
        issuetype: { id: typeId },
        summary,
        labels,
        description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: description }] }] },
      },
    }),
  });
  if (!res.ok) throw new Error(`Could not create "${summary}" (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as Created).key;
}

export interface DemoResult {
  issues: Record<string, string>;
  fences: string[];
  tryThis: string[];
}

export async function seedDemo(projectKey: string, actorAccountId: string): Promise<DemoResult> {
  const project = projectKey.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,9}$/.test(project)) throw new Error('Pick a project key, e.g. SHOP');
  const typeId = await issueTypeId(project);
  const make = (summary: string, labels: string[], description: string) => createIssue(project, typeId, summary, labels, description);

  const incident = await make(
    'Checkout dropped 4% of orders when the payment provider timed out',
    ['incident', 'chesterton-demo'],
    'Postmortem: single payment calls failed under load. Fix: retry three times with exponential backoff. Root cause is on the provider side: keep this open until they confirm the timeout bug is fixed.',
  );
  const mobile1 = await make('iOS app consumes the orders API', ['mobile-client', 'chesterton-demo'], 'First mobile client.');
  const mobile2 = await make('Android app consumes the orders API', ['mobile-client', 'chesterton-demo'], 'Second mobile client.');
  const dataTeam = await make(
    'Finance reconciliation depends on the 2am CSV export',
    ['dependency', 'chesterton-demo'],
    'The finance team imports the nightly CSV export at 2:30am. Close this when they move to the API.',
  );

  const fences: Array<{ input: FenceInput; issue?: string }> = [
    {
      issue: incident,
      input: {
        title: 'Keep the payment retry loop',
        statement: 'Payment calls from checkout retry three times with exponential backoff.',
        rationale: `${incident}: a single failed call to the payment provider dropped 4% of orders.`,
        rejectedAlternatives: ['single attempt', 'remove retry'],
        linkedIssues: [incident],
        guards: [{ type: 'removal', pattern: 'withRetry', glob: 'src/checkout/**', mode: 'block' }],
        assumptions: [
          { text: `The provider's timeout bug (tracked in ${incident}) is not fixed yet`, tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: incident, expect: 'open' } },
          { text: 'The payment provider still offers no uptime guarantee', tier: 'source', role: 'reason', cadenceDays: 30 },
        ],
      },
    },
    {
      input: {
        title: 'Postgres is the only store for order data',
        statement: 'Orders and sessions live in Postgres. No document databases in the checkout path.',
        rationale: 'Refunds and reconciliation need multi-row transactions. Two stores meant two sources of truth in 2025.',
        rejectedAlternatives: ['MongoDB', 'DynamoDB', 'document store'],
        scope: { projects: [project] },
        guards: [
          { type: 'dependency', name: 'mongodb', mode: 'warn' },
          { type: 'dependency', name: 'mongoose', mode: 'warn' },
        ],
        assumptions: [
          { text: 'Until the database licence review on 2027-03-31', tier: 'auto', role: 'condition', check: { type: 'date', op: 'before', date: '2027-03-31' } },
        ],
      },
    },
    {
      input: {
        title: 'REST for the mobile API',
        statement: 'The mobile API stays REST while we have fewer than three mobile clients.',
        rationale: 'GraphQL would add a gateway, schema reviews and caching work that two clients do not justify.',
        rejectedAlternatives: ['GraphQL'],
        linkedIssues: [mobile1, mobile2],
        assumptions: [
          {
            text: 'Fewer than three mobile clients',
            tier: 'auto',
            role: 'condition',
            check: { type: 'jql_count', jql: `project = ${project} AND labels = mobile-client`, op: '<', value: 3 },
          },
        ],
      },
    },
    {
      issue: dataTeam,
      input: {
        title: 'Keep the 2am CSV export on the legacy cron',
        statement: 'The nightly CSV export keeps running from the legacy cron server.',
        rationale: `${dataTeam}: finance reconciliation imports the file at 2:30am.`,
        linkedIssues: [dataTeam],
        guards: [{ type: 'path', glob: 'ops/cron/nightly-export*', mode: 'block' }],
        assumptions: [
          { text: `${dataTeam} is still open: finance still depends on the file`, tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: dataTeam, expect: 'open' } },
        ],
      },
    },
    {
      input: {
        title: 'Refunds over $500 need a second approver',
        statement: 'Support agents cannot issue refunds above $500 without a team lead approving.',
        rationale: 'Refund fraud in Q2 2026 cost $38k, all through single-approver refunds over $500.',
        rejectedAlternatives: ['auto-approve refunds', 'single approver'],
        assumptions: [
          { text: 'Refund fraud is still above 0.5% of refund volume', tier: 'source', role: 'reason', cadenceDays: 30 },
          { text: 'Support still has team leads on every shift', tier: 'manual', role: 'condition', cadenceDays: 14 },
        ],
      },
    },
  ];

  const service = getService();
  const keys: string[] = [];
  for (const { input, issue } of fences) {
    const fence = await service.create(input, actorAccountId, issue ? { kind: 'incident', issueKey: issue } : { kind: 'manual' });
    await service.evaluate(fence.id, jiraFacts());
    keys.push(fence.key);
  }

  return {
    issues: { incident, mobile1, mobile2, dataTeam },
    fences: keys,
    tryThis: [
      `Create a work item in ${project} called "Move user sessions to MongoDB". Chesterton comments with the precedent.`,
      `Add the label mobile-client to any other work item in ${project}. "REST for the mobile API" goes under review.`,
      `Move ${dataTeam} to Done. "Keep the 2am CSV export" becomes safe to remove.`,
      `Open ${incident} to see the Chesterton panel and the reason trail.`,
    ],
  };
}
