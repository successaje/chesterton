import type { FenceMatch } from '../core/matcher';
import type { FenceEvaluation } from '../core/status';

/** Comment Chesterton posts when new work looks like it goes against a fence. */
export function contradictionComment(match: FenceMatch): string[] {
  const f = match.fence;
  return [
    `🚧 Chesterton: this may go against ${f.key} "${f.title}".`,
    `Decided: ${f.statement}`,
    `Why: ${f.rationale}`,
    `${match.reason}. Open the Chesterton panel on this work item to link it, record an override, or ask the owner to revisit the decision.`,
  ];
}

/** Comment Chesterton posts on linked work when a fence wakes up. */
export function statusChangeComment(result: FenceEvaluation): string[] {
  const f = result.fence;
  if (result.status === 'safe_to_remove') {
    return [
      `🟢 Chesterton: ${f.key} "${f.title}" is safe to remove.`,
      `${result.explanation}.`,
      'Nothing is holding this fence up any more. Retire it, or add a new reason if it should stay.',
    ];
  }
  if (result.status === 'under_review') {
    return [
      `🟠 Chesterton: ${f.key} "${f.title}" needs a fresh decision.`,
      `${result.explanation}.`,
      'The decision was made under conditions that no longer apply. The owner should reaffirm, update or supersede it.',
    ];
  }
  return [`✅ Chesterton: ${f.key} "${f.title}" is standing again. ${result.explanation}.`];
}
