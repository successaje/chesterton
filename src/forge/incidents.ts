import { kvs } from '@forge/kvs';
import { addComment, getIncidentFacts } from '../adapters/jira';
import { incidentDraft, incidentDraftComment, type FenceDraft } from '../core/incident';
import { getService, getSettings } from './context';

/**
 * Offers a fence when an incident closes with a linked fix: one comment on
 * the incident, and a draft in its Chesterton panel. A person reviews it and
 * puts it up; nothing is created on its own. Deterministic, so it works on
 * sites without Rovo.
 */

const offeredKey = (issueKey: string) => `incident-offer:${issueKey.toUpperCase()}`;

/** The draft for this work item, if it is a closed incident with a fix and no fence yet. */
export async function draftFor(issueKey: string, asUser = false): Promise<FenceDraft | null> {
  const facts = await getIncidentFacts(issueKey, { asUser });
  if (!facts) return null;
  const draft = incidentDraft(facts);
  if (!draft) return null;
  const { attached } = await getService().forIssue(issueKey, { title: '' });
  return attached.length === 0 ? draft : null;
}

/** Comment once per incident. Called from the work item trigger after a status change. */
export async function offerIncidentFence(issueKey: string): Promise<boolean> {
  if (!(await getSettings()).suggestFromIncidents) return false;
  if (await kvs.get(offeredKey(issueKey))) return false;
  const facts = await getIncidentFacts(issueKey);
  const draft = facts && incidentDraft(facts);
  if (!facts || !draft) return false;
  const { attached } = await getService().forIssue(issueKey, { title: '' });
  if (attached.length > 0) return false;
  // Mark first: a retry after a failed comment must not post twice.
  await kvs.set(offeredKey(issueKey), new Date().toISOString());
  await addComment(issueKey, incidentDraftComment(facts, draft));
  return true;
}
