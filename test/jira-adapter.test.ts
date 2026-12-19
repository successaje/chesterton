import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as jira from '../src/adapters/jira';

/**
 * The Jira adapter against a mocked @forge/api. Checks request shapes,
 * error handling and which identity (app or user) each call uses.
 */

type Call = { as: 'app' | 'user'; path: string; init?: { method?: string; body?: string } };
const calls: Call[] = [];
let responder: (call: Call) => { status: number; body?: unknown } = () => ({ status: 200, body: {} });

function response(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body ?? '')),
  };
}

vi.mock('@forge/api', () => {
  const requester = (as: 'app' | 'user') => ({
    requestJira: async (path: string, init?: Call['init']) => {
      const call = { as, path, init };
      calls.push(call);
      const r = responder(call);
      return response(r.status, r.body);
    },
  });
  // Mirrors Forge: interpolated values are URL-encoded; URLSearchParams go in as a query string.
  const route = (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce(
      (out, s, i) => out + s + (i < values.length ? (values[i] instanceof URLSearchParams ? String(values[i]) : encodeURIComponent(String(values[i]))) : ''),
      '',
    );
  return { default: { asApp: () => requester('app'), asUser: () => requester('user') }, route };
});


beforeEach(() => {
  calls.length = 0;
  responder = () => ({ status: 200, body: {} });
});

describe('countIssues', () => {
  it('posts the JQL to the approximate count endpoint', async () => {
    responder = () => ({ status: 200, body: { count: 3 } });
    expect(await jira.countIssues('labels = mobile-client')).toBe(3);
    expect(calls[0]).toMatchObject({ as: 'app', path: '/rest/api/3/search/approximate-count', init: { method: 'POST' } });
    expect(JSON.parse(calls[0]!.init!.body!)).toEqual({ jql: 'labels = mobile-client' });
  });

  it('explains failures with the status and body', async () => {
    responder = () => ({ status: 400, body: 'Field "lables" does not exist' });
    await expect(jira.countIssues('lables = x')).rejects.toThrow('Counting work items failed (400): Field "lables" does not exist');
  });
});

describe('getIssueStatusCategory', () => {
  it('maps the status category and treats 404 as missing', async () => {
    responder = ({ path }) => (path.includes('GONE-1') ? { status: 404 } : { status: 200, body: { fields: { status: { statusCategory: { key: 'done' } } } } });
    expect(await jira.getIssueStatusCategory('OPS-77')).toBe('done');
    expect(await jira.getIssueStatusCategory('GONE-1')).toBeNull();
  });

  it('encodes the key into the path', async () => {
    await jira.getIssueStatusCategory('A B');
    expect(calls[0]!.path).toBe('/rest/api/3/issue/A%20B?fields=status');
  });
});

describe('isUserActive', () => {
  it('reads the active flag', async () => {
    responder = () => ({ status: 200, body: { active: false } });
    expect(await jira.isUserActive('acc-1')).toBe(false);
  });
});

describe('lookupIssues', () => {
  it('searches once for every key, deduped and uppercased', async () => {
    responder = () => ({ status: 200, body: { issues: [{ key: 'INC-1', fields: { summary: 'Outage', issuetype: { name: 'Incident' }, status: { statusCategory: { key: 'done' } } } }] } });
    const found = await jira.lookupIssues(['inc-1', 'INC-1']);
    expect(found).toEqual([{ key: 'INC-1', summary: 'Outage', issueType: 'Incident', priority: undefined, statusCategory: 'done', labels: [], created: undefined }]);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0]!.init!.body!).jql).toBe('key in ("INC-1")');
  });

  it('falls back to single reads when JQL rejects a missing key', async () => {
    responder = ({ path }) =>
      path.endsWith('/search/jql') ? { status: 400 } : path.includes('NOPE-9') ? { status: 404 } : { status: 200, body: { key: 'INC-1', fields: { summary: 'Outage' } } };
    const found = await jira.lookupIssues(['INC-1', 'NOPE-9']);
    expect(found.map((i) => i.key)).toEqual(['INC-1']);
  });

  it('runs as the user when asked, so hidden work items stay hidden', async () => {
    responder = () => ({ status: 200, body: { issues: [] } });
    await jira.lookupIssues(['INC-1'], { asUser: true });
    expect(calls[0]!.as).toBe('user');
  });

  it('does nothing for no keys', async () => {
    expect(await jira.lookupIssues([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('addComment', () => {
  it('posts an ADF document with one paragraph per line, as the app', async () => {
    await jira.addComment('SHOP-1', ['Hello', 'World']);
    expect(calls[0]).toMatchObject({ as: 'app', path: '/rest/api/3/issue/SHOP-1/comment', init: { method: 'POST' } });
    expect(JSON.parse(calls[0]!.init!.body!)).toEqual({
      body: {
        type: 'doc',
        version: 1,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'World' }] },
        ],
      },
    });
  });
});

describe('adfToText', () => {
  it('flattens nested documents into lines', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Move sessions ' }, { type: 'text', text: 'to MongoDB' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'faster' }] }] }] },
      ],
    };
    expect(jira.adfToText(doc).trim()).toBe('Move sessions to MongoDB\n\nfaster');
    expect(jira.adfToText(null)).toBe('');
  });
});

describe('jiraFacts', () => {
  it('refuses graph checks when no user is present', async () => {
    await expect(jira.jiraFacts().graphRowCount('team_owns_component', {})).rejects.toThrow('run when someone views the fence');
  });
});

describe('lookupIssues input hygiene', () => {
  it('drops anything that is not a work item key', async () => {
    responder = () => ({ status: 200, body: { issues: [] } });
    await jira.lookupIssues(['INC-1', '../admin', 'x"y-1', 'inc-2 ']);
    expect(JSON.parse(calls[0]!.init!.body!).jql).toBe('key in ("INC-1","INC-2")');
  });
});

describe('displayNames', () => {
  it('looks people up in one call, as the caller, and skips the ones it cannot see', async () => {
    responder = () => ({ status: 200, body: { values: [{ accountId: 'acc-1', displayName: 'Priya' }] } });
    const names = await jira.displayNames(['acc-1', 'acc-2', 'acc-1', ''], { asUser: true });
    expect(names.get('acc-1')).toBe('Priya');
    expect(names.has('acc-2')).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ as: 'user', path: '/rest/api/3/user/bulk?accountId=acc-1&accountId=acc-2&maxResults=50' });
  });

  it('returns nothing, without failing, when the lookup is refused', async () => {
    responder = () => ({ status: 403 });
    expect((await jira.displayNames(['acc-1'])).size).toBe(0);
    expect(await jira.displayNames([])).toEqual(new Map());
  });
});

describe('getIncidentFacts', () => {
  it('words each link from the incident side and reads whether linked work is done', async () => {
    responder = () => ({
      status: 200,
      body: {
        key: 'INC-231',
        fields: {
          summary: 'Payments failing',
          issuetype: { name: 'Incident' },
          labels: [],
          status: { statusCategory: { key: 'done' } },
          project: { key: 'INC' },
          issuelinks: [
            { type: { inward: 'is fixed by', outward: 'fixes' }, inwardIssue: { key: 'SHOP-1', fields: { summary: 'Retry', status: { statusCategory: { key: 'done' } } } } },
            { type: { inward: 'is blocked by', outward: 'blocks' }, outwardIssue: { key: 'SHOP-2', fields: { summary: 'Docs', status: { statusCategory: { key: 'new' } } } } },
            { type: { inward: 'x', outward: 'y' } },
          ],
        },
      },
    });
    const facts = await jira.getIncidentFacts('INC-231');
    expect(facts).toMatchObject({ key: 'INC-231', issueType: 'Incident', done: true, project: 'INC' });
    expect(facts!.links).toEqual([
      { key: 'SHOP-1', title: 'Retry', relation: 'is fixed by', done: true },
      { key: 'SHOP-2', title: 'Docs', relation: 'blocks', done: false },
    ]);
    expect(calls[0]!.as).toBe('app');
  });

  it('returns null when the work item cannot be read', async () => {
    responder = () => ({ status: 404 });
    expect(await jira.getIncidentFacts('INC-1')).toBeNull();
  });
});
