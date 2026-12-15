import type { CommitInfo } from './history';

/**
 * Parses `git log` output pasted by a person or sent by a coding agent.
 *
 * Supported formats:
 * - the default `git log` output (commit / Author / Date / indented message),
 * - one commit per line: `<hash><TAB or space><date><TAB or space><subject>`
 *   (e.g. `git log --format='%h%x09%as%x09%s'`),
 * - `git log --oneline`: `<hash> <subject>`.
 */
export function parseGitLog(text: string): CommitInfo[] {
  const input = text.replace(/\r\n/g, '\n').trim();
  if (!input) return [];
  if (/^commit [0-9a-f]{7,40}\b/m.test(input)) return parseDefault(input);
  return input
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseLine)
    .filter((c): c is CommitInfo => c !== null);
}

function parseDefault(input: string): CommitInfo[] {
  const out: CommitInfo[] = [];
  for (const block of input.split(/^(?=commit [0-9a-f]{7,40}\b)/m)) {
    const hash = /^commit ([0-9a-f]{7,40})/.exec(block)?.[1];
    if (!hash) continue;
    const author = /^Author:\s*(.+?)\s*(?:<.*>)?$/m.exec(block)?.[1];
    const dateText = /^(?:Date|AuthorDate):\s*(.+)$/m.exec(block)?.[1]?.trim();
    const message = block
      .split('\n')
      .filter((l) => /^ {4}/.test(l) || l === '')
      .map((l) => l.replace(/^ {4}/, ''))
      .join('\n')
      .trim();
    const parsed = dateText ? Date.parse(dateText) : NaN;
    out.push({ hash, author, message, date: Number.isNaN(parsed) ? (dateText ?? '') : new Date(parsed).toISOString().slice(0, 10) });
  }
  return out;
}

function parseLine(line: string): CommitInfo | null {
  const withDate = /^([0-9a-f]{7,40})[\t ]+(\d{4}-\d{2}-\d{2})(?:[T ][\d:+\-Z]*)?[\t ]+(.+)$/.exec(line);
  if (withDate) return { hash: withDate[1]!, date: withDate[2]!, message: withDate[3]! };
  const oneline = /^([0-9a-f]{7,40})\s+(.+)$/.exec(line);
  if (oneline) return { hash: oneline[1]!, date: '', message: oneline[2]! };
  return null;
}
