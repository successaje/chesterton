import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { DemoResult } from './demo';

/**
 * The guided tour: what a judge or first-time admin sees on an empty site.
 *
 * 1. If the site has no project, Chesterton can create a small demo project.
 * 2. Sample decisions are loaded into it (see demo.ts).
 * 3. Three one-click steps make Chesterton react for real: a contradiction,
 *    a fence waking up, and a fence becoming safe to remove.
 *
 * Every call here runs as the signed-in person, so Jira's own permissions
 * apply. The browser only names a step; what each step does is fixed here.
 */

export type TourStep = 'contradiction' | 'wakeUp' | 'clear';

export interface TourState {
  project: string;
  issues: DemoResult['issues'];
  fences: string[];
  createdAt: string;
  steps: Partial<Record<TourStep, string>>;
  dismissed?: boolean;
}

export interface ProjectSummary {
  key: string;
  name: string;
}

const TOUR_KEY = 'tour:v1';

export async function getTour(): Promise<TourState | null> {
  return ((await kvs.get(TOUR_KEY)) as TourState | undefined) ?? null;
}

export async function saveTour(state: TourState): Promise<TourState> {
  await kvs.set(TOUR_KEY, state);
  return state;
}

/** True when the signed-in person is a Jira administrator. */
export async function isJiraAdmin(): Promise<boolean> {
  const res = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
  return data.permissions?.ADMINISTER?.havePermission === true;
}

/** Projects the signed-in person can browse. */
export async function listProjects(): Promise<ProjectSummary[]> {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { values?: Array<{ key: string; name: string }> };
  return (data.values ?? []).map(({ key, name }) => ({ key, name }));
}

const DEMO_KEYS = ['SHOP', 'CHDEMO', 'FENCE', 'CHST'];

/** Creates a small software project for the demo, led by the signed-in person. */
export async function createDemoProject(leadAccountId: string): Promise<ProjectSummary> {
  const existing = new Set((await listProjects()).map((p) => p.key));
  const key = DEMO_KEYS.find((k) => !existing.has(k));
  if (!key) throw new Error('Pick one of your projects for the demo');
  const res = await api.asUser().requestJira(route`/rest/api/3/project`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      key,
      name: key === 'SHOP' ? 'Shop' : 'Chesterton demo',
      projectTypeKey: 'software',
      projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
      leadAccountId,
      assigneeType: 'UNASSIGNED',
      description: 'Sample project for trying Chesterton. Safe to delete.',
    }),
  });
  if (!res.ok) throw new Error(`Could not create a demo project (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return { key, name: key === 'SHOP' ? 'Shop' : 'Chesterton demo' };
}

async function createIssue(project: string, summary: string, labels: string[], description: string): Promise<string> {
  const meta = await api.asUser().requestJira(route`/rest/api/3/issue/createmeta/${project}/issuetypes`, {
    headers: { Accept: 'application/json' },
  });
  if (!meta.ok) throw new Error(`Could not read work types for ${project} (${meta.status})`);
  const data = (await meta.json()) as { issueTypes?: Array<{ id: string; name: string; subtask?: boolean }>; values?: Array<{ id: string; name: string; subtask?: boolean }> };
  const types = (data.issueTypes ?? data.values ?? []).filter((t) => !t.subtask);
  const type = types.find((t) => /^task$/i.test(t.name)) ?? types[0];
  if (!type) throw new Error(`${project} has no work types Chesterton can use`);
  const res = await api.asUser().requestJira(route`/rest/api/3/issue`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        project: { key: project },
        issuetype: { id: type.id },
        summary,
        labels,
        description: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: description }] }] },
      },
    }),
  });
  if (!res.ok) throw new Error(`Could not create "${summary}" (${res.status})`);
  return ((await res.json()) as { key: string }).key;
}

async function moveToDone(issueKey: string): Promise<void> {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Could not read transitions for ${issueKey} (${res.status})`);
  const data = (await res.json()) as { transitions?: Array<{ id: string; to?: { statusCategory?: { key?: string } } }> };
  const done = data.transitions?.find((t) => t.to?.statusCategory?.key === 'done');
  if (!done) throw new Error(`${issueKey} has no transition to Done`);
  const move = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/transitions`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ transition: { id: done.id } }),
  });
  if (!move.ok) throw new Error(`Could not move ${issueKey} to Done (${move.status})`);
}

/** Runs one tour step and returns the work item it touched. */
export async function runTourStep(tour: TourState, step: TourStep): Promise<string> {
  switch (step) {
    case 'contradiction':
      return createIssue(
        tour.project,
        'Move user sessions to MongoDB',
        ['chesterton-demo'],
        'Sessions would be faster in MongoDB than in Postgres. Created by the Chesterton tour.',
      );
    case 'wakeUp':
      return createIssue(
        tour.project,
        'Web app consumes the orders API',
        ['mobile-client', 'chesterton-demo'],
        'A third client for the orders API. Created by the Chesterton tour.',
      );
    case 'clear':
      await moveToDone(tour.issues.dataTeam!);
      return tour.issues.dataTeam!;
  }
}
