/**
 * Registers Chesterton's Teamwork Graph queries as persisted queries.
 *
 * New Forge apps cannot run raw Cypher, so each query in src/graph/queries.ts
 * is registered once per app. The script prints the
 * `forge variables set` command that hands the query keys to the app.
 *
 * Usage:
 *
 *   ATLASSIAN_SITE=your-site.atlassian.net \
 *   ATLASSIAN_EMAIL=you@example.com \
 *   ATLASSIAN_API_TOKEN=<your token> \
 *   npm run graph:register [-- --dry-run]
 *
 * Your token stays in your shell. Nothing is written to disk.
 * See docs/teamwork-graph.md.
 */
import { readFileSync } from 'node:fs';
import { GRAPH_QUERIES } from '../src/graph/queries';

const dryRun = process.argv.includes('--dry-run');
const manifest = readFileSync(new URL('../manifest.yml', `file://${__filename}`), 'utf8');
const appId = /^\s*id:\s*(ari:cloud:ecosystem::app\/[\w-]+)/m.exec(manifest)?.[1];
if (!appId || appId.endsWith('000000000000')) {
  console.error('Run `forge register` first so manifest.yml has your app id.');
  if (!dryRun) process.exit(1);
}

function paramsSchema(params: Array<{ key: string; label: string }>) {
  return {
    type: 'object',
    properties: Object.fromEntries(params.map((p) => [p.key, { type: 'string', description: p.label }])),
    required: params.map((p) => p.key),
  };
}

const payloads = GRAPH_QUERIES.map((q) => ({ appId, name: `chesterton_${q.name}`, cypher: q.cypher, paramsSchema: paramsSchema(q.params) }));

if (dryRun) {
  console.log(JSON.stringify(payloads, null, 2));
  process.exit(0);
}

const { ATLASSIAN_SITE: site, ATLASSIAN_EMAIL: email, ATLASSIAN_API_TOKEN: token } = process.env;
if (!site || !email || !token) {
  console.error('Set ATLASSIAN_SITE, ATLASSIAN_EMAIL and ATLASSIAN_API_TOKEN (see docs/teamwork-graph.md).');
  process.exit(1);
}

async function main(): Promise<void> {
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const keys: Record<string, string> = {};
  for (const [i, payload] of payloads.entries()) {
    const res = await fetch(`https://${site.replace(/^https?:\/\//, '')}/gateway/api/twg/cypher-queries`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`✗ ${payload.name}: ${res.status} ${text.slice(0, 300)}`);
      process.exitCode = 1;
      continue;
    }
    const body = JSON.parse(text) as { queryKey?: string; key?: string; id?: string };
    const key = body.queryKey ?? body.key ?? body.id;
    if (!key) {
      console.error(`? ${payload.name}: registered, but no key in the response: ${text.slice(0, 300)}`);
      continue;
    }
    keys[GRAPH_QUERIES[i]!.name] = key;
    console.log(`✓ ${payload.name} → ${key}`);
  }

  if (Object.keys(keys).length) {
    console.log('\nNow hand the keys to the app:\n');
    console.log(`npx forge variables set CHESTERTON_TWG_QUERIES '${JSON.stringify(keys)}'`);
    console.log('npx forge deploy\n');
  }
}

void main();
