import { parseUnifiedDiff } from '../../../src/core/diff';
import { checkGuards } from '../../../src/core/guards';
import { FENCES_FILE_PATH, freshnessNote, mergeVerdict, parseFencesFile, parseOverrides, type MergeVerdict } from '../../../src/core/repofile';

/**
 * The merge check, independent of Forge so it can be tested with a fake
 * Bitbucket. `get` fetches a Bitbucket REST path (relative to /2.0) and
 * returns the status and body text.
 */
export type BitbucketGet = (path: string) => Promise<{ status: number; text: string }>;

export interface PullRequestRef {
  workspace: string;
  repository: string;
  id: number;
}

interface PullRequest {
  description?: string;
  source?: { commit?: { hash?: string } };
  destination?: { commit?: { hash?: string }; repository?: { full_name?: string } };
}

export async function runMergeCheck(ref: PullRequestRef, get: BitbucketGet, now: Date = new Date()): Promise<MergeVerdict> {
  if (!Number.isInteger(ref.id) || ref.id <= 0) throw new Error('Invalid pull request id');
  const base = `/repositories/${encodeURIComponent(ref.workspace)}/${encodeURIComponent(ref.repository)}`;

  const prRes = await get(`${base}/pullrequests/${ref.id}`);
  if (prRes.status !== 200) throw new Error(`Could not read pull request ${ref.id} (${prRes.status})`);
  const pr = JSON.parse(prRes.text) as PullRequest;
  const target = pr.destination?.commit?.hash;
  if (!target || !/^[0-9a-f]{7,40}$/i.test(target)) throw new Error('Pull request has no valid target commit');

  // Read fences from the TARGET branch. Reading them from the source branch
  // would let a pull request delete a fence and pass its own check.
  const fileRes = await get(`${base}/src/${target}/${FENCES_FILE_PATH}`);
  if (fileRes.status === 404) {
    return { success: true, message: `Chesterton: no ${FENCES_FILE_PATH} on the target branch, nothing to check.`, overridden: [] };
  }
  if (fileRes.status !== 200) throw new Error(`Could not read ${FENCES_FILE_PATH} (${fileRes.status})`);
  const parsed = parseFencesFile(fileRes.text);
  if (!parsed.ok) return { success: false, message: `Chesterton: ${parsed.error}. Fix the file or export it again from Jira.`, overridden: [] };

  const diffRes = await get(`${base}/pullrequests/${ref.id}/diff`);
  if (diffRes.status !== 200) throw new Error(`Could not read the diff (${diffRes.status})`);
  const changes = parseUnifiedDiff(diffRes.text);

  const report = checkGuards(parsed.fences, changes, { repository: pr.destination?.repository?.full_name });
  const decided = mergeVerdict(report, parseOverrides(pr.description));
  const verdict = { ...decided, message: decided.message + freshnessNote(parsed.exportedAt, now) };

  const touchesFile = changes.files.some((f) => f.path === FENCES_FILE_PATH || f.previousPath === FENCES_FILE_PATH);
  if (touchesFile && verdict.success) {
    return { ...verdict, message: `${verdict.message} This pull request also edits ${FENCES_FILE_PATH}; fence changes take effect after it merges.` };
  }
  return verdict;
}
