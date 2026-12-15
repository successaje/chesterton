import { addComment, getWorkItemText, jiraFacts } from '../adapters/jira';
import type { Fence } from '../core/types';
import { ensureMigrated, migrate } from '../storage/sql';
import { getService, getSettings } from './context';
import { contradictionComment, statusChangeComment } from './messages';

/**
 * Jira product events and the scheduled job. These run as the app, with no
 * user, so Teamwork Graph checks keep their last result (see EvaluateOptions).
 */

interface IssueEvent {
  eventType?: string;
  selfGenerated?: boolean;
  issue?: { key?: string; fields?: { summary?: string } };
  changelog?: { items?: Array<{ field?: string }> };
}

/** Applies database migrations on install and upgrade. */
export async function onInstalled(): Promise<void> {
  await migrate();
}

/** Fences with a check that names this work item. */
function watchesIssue(fence: Fence, issueKey: string): boolean {
  return fence.assumptions.some(
    (a) =>
      (a.check?.type === 'issue_status' || a.check?.type === 'issue_exists') && a.check.issueKey === issueKey,
  );
}

/** Fences whose counts could change when any work item changes. */
function hasCounts(fence: Fence): boolean {
  return fence.assumptions.some((a) => a.check?.type === 'jql_count');
}

async function notifyLinked(changed: Awaited<ReturnType<ReturnType<typeof getService>['evaluateAll']>>['changed']): Promise<void> {
  const settings = await getSettings();
  if (!settings.commentOnStatusChange) return;
  for (const result of changed) {
    for (const key of result.fence.linkedIssues.slice(0, 10)) {
      await addComment(key, statusChangeComment(result)).catch((e) => console.warn(`Could not comment on ${key}`, e));
    }
  }
}

/**
 * On work item created or updated:
 * 1. re-check fences that watch this work item, or count work items;
 * 2. for new work items, warn when the work looks like it goes against a fence.
 */
export async function onIssueEvent(event: IssueEvent): Promise<void> {
  if (event.selfGenerated) return;
  const issueKey = event.issue?.key;
  if (!issueKey) return;
  await ensureMigrated();
  const service = getService();

  const { changed } = await service.evaluateAll(jiraFacts(), {
    keepGraph: true,
    only: (f) => watchesIssue(f, issueKey) || hasCounts(f),
  });
  await notifyLinked(changed);

  if (event.eventType !== 'avi:jira:created:issue') return;
  const settings = await getSettings();
  if (!settings.commentOnContradiction) return;
  const work = await getWorkItemText(issueKey);
  if (!work) return;
  const matches = await service.checkWork({
    title: work.title,
    description: work.description,
    project: work.project,
    components: work.components,
    labels: work.labels,
  });
  const strong = matches.find((m) => m.score >= settings.contradictionThreshold);
  if (!strong) return;
  await addComment(issueKey, contradictionComment(strong));
  // Flagging is part of the fence's audit trail.
  await service.recordContradiction(strong.fence.id, issueKey, strong.reason, strong.score);
}

/** Daily: re-check every fence and wake up the ones whose assumptions broke. */
export async function nightly(): Promise<{ checked: number; changed: number }> {
  await ensureMigrated();
  const { checked, changed } = await getService().evaluateAll(jiraFacts(), { keepGraph: true });
  await notifyLinked(changed);
  return { checked, changed: changed.length };
}
