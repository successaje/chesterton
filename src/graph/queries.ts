/**
 * Persisted Teamwork Graph queries.
 *
 * New Forge apps cannot send raw Cypher at runtime. Each query below is
 * registered once (see `scripts/register-graph-queries.mjs` and
 * docs/teamwork-graph.md); the returned query keys are given to the app
 * through the `CHESTERTON_TWG_QUERIES` Forge environment variable.
 *
 * Every query returns one row per match (never an aggregate, which would
 * always return one row), so a graph check can use `expect: non_empty`.
 */
export interface GraphQueryDefinition {
  name: string;
  description: string;
  /** Parameters a person fills in when they pick this query. */
  params: Array<{ key: string; label: string; example: string }>;
  cypher: string;
  /** Teamwork Graph scopes the query reads (every hop counts). */
  scopes: string[];
}

export const GRAPH_QUERIES: GraphQueryDefinition[] = [
  {
    name: 'team_owns_component',
    description: 'A team still owns a Compass component',
    params: [
      { key: 'team', label: 'Team name', example: 'Payments' },
      { key: 'component', label: 'Component name', example: 'checkout-service' },
    ],
    cypher: [
      'MATCH (t:AtlassianTeam)-[:atlassian_team_owns_compass_component]->(c:CompassComponent)',
      'WHERE toLower(t.displayName) CONTAINS toLower($team) AND toLower(c.name) CONTAINS toLower($component)',
      'RETURN distinct c.name as component',
    ].join('\n'),
    scopes: ['read:graph:team:atlassian', 'read:graph:component:compass'],
  },
  {
    name: 'user_in_team',
    description: 'A person is still a member of a team',
    params: [
      { key: 'user', label: 'Person (account ID)', example: '5b10ac8d82e05b22cc7d4ef5' },
      { key: 'team', label: 'Team name', example: 'Platform' },
    ],
    cypher: [
      'MATCH (u:AtlassianUser)-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam)',
      'WHERE u.ari ENDS WITH $user AND toLower(t.displayName) CONTAINS toLower($team)',
      'RETURN distinct t.displayName as team',
    ].join('\n'),
    scopes: ['read:graph:user:atlassian', 'read:graph:team:atlassian'],
  },
];

export function findGraphQuery(name: string): GraphQueryDefinition | undefined {
  return GRAPH_QUERIES.find((q) => q.name === name);
}

/** Reads `{ "team_owns_component": "<queryKey>", ... }` from the environment. */
export function registeredQueryKeys(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const raw = env.CHESTERTON_TWG_QUERIES;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  } catch {
    return {};
  }
}
