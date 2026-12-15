import api, { assumeTrustedRoute, routeFromAbsolute } from '@forge/api';
import { runMergeCheck, type BitbucketGet } from './check';

/**
 * Chesterton merge check for Bitbucket.
 *
 * Reads `.chesterton/fences.json` (exported from Chesterton for Jira) from the
 * target branch, checks the pull request diff against every guard, and blocks
 * the merge when a blocking guard is hit, explaining why the fence exists.
 */

interface MergeCheckEvent {
  workspace: { uuid: string };
  repository: { uuid: string };
  pullrequest: { id: number };
  trigger?: { type?: string };
}

const MAX_REDIRECTS = 3;

/**
 * GET a Bitbucket path as the app, following the 302s that diff endpoints
 * return. `runMergeCheck` builds every path from encoded segments (UUIDs from
 * the event, an integer id and a validated commit hash), so it is trusted.
 */
const get: BitbucketGet = async (path) => {
  let res = await api.asApp().requestBitbucket(assumeTrustedRoute(`/2.0${path}`), { headers: { Accept: '*/*' }, redirect: 'manual' });
  for (let i = 0; i < MAX_REDIRECTS && res.status >= 300 && res.status < 400; i++) {
    const location = res.headers.get('location');
    if (!location) break;
    res = await api.asApp().requestBitbucket(routeFromAbsolute(location), { headers: { Accept: '*/*' } });
  }
  return { status: res.status, text: await res.text() };
};

export async function checkPullRequest(event: MergeCheckEvent): Promise<{ success: boolean; message: string }> {
  const { success, message } = await runMergeCheck(
    { workspace: event.workspace.uuid, repository: event.repository.uuid, id: event.pullrequest.id },
    get,
  );
  return { success, message };
}
