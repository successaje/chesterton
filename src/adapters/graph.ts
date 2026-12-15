import api from '@forge/api';
import { findGraphQuery, registeredQueryKeys } from '../graph/queries';

/**
 * Teamwork Graph access. The Teamwork Graph API only runs as a signed-in
 * user, so these functions must be called from UI resolvers, never from
 * triggers or the scheduled job.
 */

const CUSTOM_QUERY = `query chesterton_customQuery($queryKey: String!, $queryParams: CypherRequestParams) {
  customQuery(queryKey: $queryKey, queryParams: $queryParams, first: 25) {
    edges { node { columns { key value { __typename } } } }
  }
}`;

interface GraphResponse {
  data?: { customQuery?: { edges?: Array<{ node?: { columns?: Array<{ key: string; value: unknown }> } }> } };
  errors?: Array<{ message?: string }>;
}

/** Counts rows from a persisted query, as the current user. */
export async function graphRowCount(query: string, params: Record<string, string>): Promise<number> {
  const definition = findGraphQuery(query);
  if (!definition) throw new Error(`Unknown Teamwork Graph query "${query}"`);
  const queryKey = registeredQueryKeys()[query];
  if (!queryKey) throw new Error(`Teamwork Graph query "${query}" is not registered yet`);

  const user = api.asUser() as unknown as {
    requestTeamworkGraph(query: string, variables?: Record<string, unknown>): Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
  };
  const res = await user.requestTeamworkGraph(CUSTOM_QUERY, { queryKey, queryParams: params });
  if (!res.ok) throw new Error(`Teamwork Graph request failed (${res.status})`);
  const body = (await res.json()) as GraphResponse;
  if (body.errors?.length) throw new Error(body.errors[0]?.message ?? 'Teamwork Graph error');
  const edges = body.data?.customQuery?.edges ?? [];
  // Queries return one row of collected nodes; count non-empty collections.
  return edges.reduce((n, edge) => {
    const columns = edge.node?.columns ?? [];
    const nonEmpty = columns.some((c) => {
      const v = c.value as { nodes?: unknown[] } | null;
      return v !== null && (!Array.isArray(v?.nodes) || v.nodes.length > 0);
    });
    return n + (nonEmpty ? 1 : 0);
  }, 0);
}

/** True when graph checks can run: at least one query is registered. */
export function graphAvailable(): boolean {
  return Object.keys(registeredQueryKeys()).length > 0;
}
