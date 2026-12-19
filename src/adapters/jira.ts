import api, { route } from '@forge/api';
import type { FactProvider } from '../core/checks';
import type { IncidentFacts, LinkedItem } from '../core/incident';
import type { IssueInfo } from '../core/history';

/**
 * Jira REST access for Chesterton. Every call runs as the app by default, so
 * scheduled checks see the same data no matter who is signed in. Pass
 * `asUser` from UI resolvers to respect the viewer's permissions.
 */

type Requester = ReturnType<typeof api.asApp>;

export interface JiraOptions {
  asUser?: boolean;
}

function requester({ asUser }: JiraOptions = {}): Requester {
  return asUser ? api.asUser() : api.asApp();
}

async function failIfNotOk(res: { ok: boolean; status: number; text(): Promise<string> }, what: string): Promise<void> {
  if (res.ok) return;
  const body = await res.text().catch(() => '');
  throw new Error(`${what} failed (${res.status})${body ? `: ${body.slice(0, 200)}` : ''}`);
}

export async function countIssues(jql: string, options?: JiraOptions): Promise<number> {
  const res = await requester(options).requestJira(route`/rest/api/3/search/approximate-count`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql }),
  });
  await failIfNotOk(res, 'Counting work items');
  const data = (await res.json()) as { count?: number };
  return data.count ?? 0;
}

export async function getIssueStatusCategory(
  issueKey: string,
  options?: JiraOptions,
): Promise<'new' | 'indeterminate' | 'done' | null> {
  const res = await requester(options).requestJira(route`/rest/api/3/issue/${issueKey}?fields=status`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  await failIfNotOk(res, `Reading ${issueKey}`);
  const data = (await res.json()) as { fields?: { status?: { statusCategory?: { key?: string } } } };
  const key = data.fields?.status?.statusCategory?.key;
  return key === 'new' || key === 'indeterminate' || key === 'done' ? key : 'indeterminate';
}

export async function isUserActive(accountId: string, options?: JiraOptions): Promise<boolean | null> {
  const res = await requester(options).requestJira(route`/rest/api/3/user?accountId=${accountId}`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  await failIfNotOk(res, 'Reading the user');
  const data = (await res.json()) as { active?: boolean };
  return data.active ?? false;
}

/**
 * Display names for account IDs (at most 50 at a time). People the caller
 * can't see are simply missing from the result.
 */
export async function displayNames(accountIds: string[], options?: JiraOptions): Promise<Map<string, string>> {
  const ids = [...new Set(accountIds.filter(Boolean))].slice(0, 50);
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  const query = new URLSearchParams([...ids.map((id): [string, string] => ['accountId', id]), ['maxResults', '50']]);
  const res = await requester(options).requestJira(route`/rest/api/3/user/bulk?${query}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return out;
  const data = (await res.json()) as { values?: Array<{ accountId?: string; displayName?: string }> };
  for (const u of data.values ?? []) if (u.accountId && u.displayName) out.set(u.accountId, u.displayName);
  return out;
}

interface SearchIssue {
  key: string;
  fields: {
    summary?: string;
    issuetype?: { name?: string };
    priority?: { name?: string };
    status?: { statusCategory?: { key?: string } };
    labels?: string[];
    created?: string;
    description?: unknown;
    components?: Array<{ name?: string }>;
    project?: { key?: string };
  };
}

function toIssueInfo(issue: SearchIssue): IssueInfo {
  const category = issue.fields.status?.statusCategory?.key;
  return {
    key: issue.key,
    summary: issue.fields.summary ?? issue.key,
    issueType: issue.fields.issuetype?.name ?? 'Work item',
    priority: issue.fields.priority?.name,
    statusCategory: category === 'new' || category === 'done' ? category : 'indeterminate',
    labels: issue.fields.labels ?? [],
    created: issue.fields.created,
  };
}

const LOOKUP_FIELDS = ['summary', 'issuetype', 'priority', 'status', 'labels', 'created'];

async function searchByJql(jql: string, options?: JiraOptions): Promise<SearchIssue[] | null> {
  const res = await requester(options).requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, fields: LOOKUP_FIELDS, maxResults: 100 }),
  });
  // JQL fails as a whole when one key does not exist; the caller falls back.
  if (res.status === 400) return null;
  await failIfNotOk(res, 'Searching work items');
  const data = (await res.json()) as { issues?: SearchIssue[] };
  return data.issues ?? [];
}

async function getOne(key: string, options?: JiraOptions): Promise<IssueInfo | null> {
  const res = await requester(options).requestJira(
    route`/rest/api/3/issue/${key}?fields=${LOOKUP_FIELDS.join(',')}`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return null;
  return toIssueInfo((await res.json()) as SearchIssue);
}

/** Looks up work items by key. Missing or hidden keys are left out. */
export async function lookupIssues(keys: string[], options?: JiraOptions): Promise<IssueInfo[]> {
  // Only well-formed keys: anything else can't be a work item, and would break the path or JQL.
  const unique = [...new Set(keys.map((k) => String(k).trim().toUpperCase()))]
    .filter((k) => /^[A-Z][A-Z0-9_]*-\d+$/.test(k))
    .slice(0, 100);
  if (unique.length === 0) return [];
  const found = await searchByJql(`key in (${unique.map((k) => `"${k}"`).join(',')})`, options);
  if (found) return found.map(toIssueInfo);
  const one = await Promise.all(unique.slice(0, 25).map((k) => getOne(k, options)));
  return one.filter((i): i is IssueInfo => i !== null);
}

export interface WorkItemText {
  key: string;
  title: string;
  description: string;
  project?: string;
  components: string[];
  labels: string[];
  issueType: string;
}

/** Reads the text Chesterton matches against fences. */
export async function getWorkItemText(issueKey: string, options?: JiraOptions): Promise<WorkItemText | null> {
  const res = await requester(options).requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,components,labels,project,issuetype`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return null;
  const issue = (await res.json()) as SearchIssue;
  return {
    key: issue.key,
    title: issue.fields.summary ?? '',
    description: adfToText(issue.fields.description),
    project: issue.fields.project?.key,
    components: (issue.fields.components ?? []).map((c) => c.name ?? '').filter(Boolean),
    labels: issue.fields.labels ?? [],
    issueType: issue.fields.issuetype?.name ?? '',
  };
}

interface LinkSide {
  key?: string;
  fields?: { summary?: string; status?: { statusCategory?: { key?: string } } };
}

/** What Chesterton needs to offer a fence for a closed incident. */
export async function getIncidentFacts(issueKey: string, options?: JiraOptions): Promise<IncidentFacts | null> {
  const res = await requester(options).requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,labels,project,issuetype,status,issuelinks`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) return null;
  const issue = (await res.json()) as SearchIssue & {
    fields: { issuelinks?: Array<{ type?: { inward?: string; outward?: string }; inwardIssue?: LinkSide; outwardIssue?: LinkSide }> };
  };
  const links: LinkedItem[] = [];
  for (const l of issue.fields.issuelinks ?? []) {
    // Jira words each link from this work item's side: inward text for an inward issue.
    const other = l.inwardIssue ?? l.outwardIssue;
    if (!other?.key) continue;
    links.push({
      key: other.key,
      title: other.fields?.summary ?? '',
      relation: (l.inwardIssue ? l.type?.inward : l.type?.outward) ?? '',
      done: other.fields?.status?.statusCategory?.key === 'done',
    });
  }
  return {
    key: issue.key,
    title: issue.fields.summary ?? '',
    issueType: issue.fields.issuetype?.name ?? '',
    labels: issue.fields.labels ?? [],
    done: issue.fields.status?.statusCategory?.key === 'done',
    project: issue.fields.project?.key,
    links,
  };
}

/** Flattens Atlassian Document Format to plain text. */
export function adfToText(node: unknown): string {
  if (!node || typeof node !== 'object') return typeof node === 'string' ? node : '';
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (n.type === 'text') return n.text ?? '';
  const inner = (n.content ?? []).map(adfToText).join(n.type === 'doc' ? '\n' : '');
  return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote'].includes(n.type ?? '') ? `${inner}\n` : inner;
}

/** Posts a comment on a work item, as the app. Body is plain text paragraphs. */
export async function addComment(issueKey: string, paragraphs: string[]): Promise<void> {
  const body = {
    type: 'doc',
    version: 1,
    content: paragraphs.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })),
  };
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  await failIfNotOk(res, `Commenting on ${issueKey}`);
}

/** Lists project keys, used by the assumption compiler to recognise "in MOB". */
export async function listProjectKeys(options?: JiraOptions): Promise<string[]> {
  const res = await requester(options).requestJira(route`/rest/api/3/project/search?maxResults=100`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { values?: Array<{ key: string }> };
  return (data.values ?? []).map((p) => p.key);
}

/**
 * A FactProvider backed by Jira. Teamwork Graph queries are delegated to
 * `graphRowCount`, which can only run with a signed-in user.
 */
export function jiraFacts(
  graphRowCount: FactProvider['graphRowCount'] = async () => {
    throw new Error('Teamwork Graph checks run when someone views the fence');
  },
  options?: JiraOptions,
): FactProvider {
  return {
    now: () => new Date(),
    countIssues: (jql) => countIssues(jql, options),
    getIssueStatusCategory: (key) => getIssueStatusCategory(key, options),
    isUserActive: (id) => isUserActive(id, options),
    graphRowCount,
  };
}
