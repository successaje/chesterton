import picomatch from 'picomatch';
import { addedDependencies, type ChangeSet } from './diff';
import type { Fence, GuardMode, GuardRule } from './types';

export interface GuardHit {
  fence: Pick<Fence, 'id' | 'key' | 'title' | 'statement' | 'rationale' | 'status' | 'ownerAccountId'>;
  guard: GuardRule;
  /** The effective mode after taking the fence's status into account. */
  mode: GuardMode | 'clear';
  file: string;
  /** The offending line, when the guard matched content. */
  line?: string;
  message: string;
}

export interface GuardReport {
  hits: GuardHit[];
  /** True when at least one hit blocks the change. */
  blocked: boolean;
  summary: string;
}

const matcherCache = new Map<string, (path: string) => boolean>();
function globMatcher(glob: string): (path: string) => boolean {
  let m = matcherCache.get(glob);
  if (!m) {
    m = picomatch(glob, { dot: true, nocase: true });
    matcherCache.set(glob, m);
  }
  return m;
}

/**
 * What each fence guards in a given file, in plain words: "removing `withRetry`",
 * "any change". Used to answer "why does this file look like this?" even when
 * its commits mention no work item. Dependency guards are about manifests, not
 * a particular file, so they are left out.
 */
export function guardsForPath(fences: Fence[], path: string, repository?: string): Map<string, string[]> {
  const file = path.replace(/^\.?\//, '');
  const out = new Map<string, string[]>();
  for (const fence of fences) {
    if (!inScope(fence, repository)) continue;
    const notes: string[] = [];
    for (const g of fence.guards) {
      if (g.type === 'path' && globMatcher(g.glob)(file)) notes.push('any change');
      else if (g.type === 'removal' && (!g.glob || globMatcher(g.glob)(file))) notes.push(`removing \`${g.pattern}\``);
      else if (g.type === 'addition' && (!g.glob || globMatcher(g.glob)(file))) notes.push(`adding \`${g.pattern}\``);
    }
    if (notes.length) out.set(fence.id, notes);
  }
  return out;
}

/** Compiles a user-supplied pattern. Invalid regular expressions match literally. */
export function compilePattern(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
}

function inScope(fence: Fence, repository?: string): boolean {
  const repos = fence.scope.repositories;
  if (!repos || repos.length === 0 || !repository) return true;
  return repos.some((r) => r.toLowerCase() === repository.toLowerCase());
}

/**
 * Fences that are standing or under review are enforced as written.
 * A fence that is safe to remove still warns (it never blocks): its reason
 * looks gone, but a work item closed by mistake must not quietly approve
 * deleting an incident fix. The guard ends only when the owner takes the
 * fence down, which retires it.
 */
function effectiveMode(fence: Fence, mode: GuardMode): GuardHit['mode'] | null {
  switch (fence.status) {
    case 'standing':
    case 'under_review':
      return mode;
    case 'safe_to_remove':
      return 'warn';
    case 'superseded':
    case 'retired':
      return null;
  }
}

function describeHit(guard: GuardRule, fence: Fence, file: string, mode: GuardHit['mode']): string {
  const verb = mode === 'clear' ? 'touches' : mode === 'block' ? 'is blocked by' : 'goes against';
  const lead =
    guard.type === 'dependency'
      ? `Adding \`${guard.name}\` in ${file}`
      : guard.type === 'removal'
        ? `Removing \`${guard.pattern}\` from ${file}`
        : guard.type === 'addition'
          ? `Adding \`${guard.pattern}\` to ${file}`
          : `Changing ${file}`;
  const tail =
    fence.status === 'safe_to_remove' ? '. Its reason looks gone, so it is safe to remove once the owner takes the fence down in Chesterton' : '';
  return `${lead} ${verb} ${fence.key} "${fence.title}"${tail}`;
}

/** Runs every guard of every fence against a change set. */
export function checkGuards(
  fences: Fence[],
  changes: ChangeSet,
  options: { repository?: string } = {},
): GuardReport {
  const hits: GuardHit[] = [];
  const deps = addedDependencies(changes);

  for (const fence of fences) {
    if (!inScope(fence, options.repository)) continue;
    for (const guard of fence.guards) {
      const mode = effectiveMode(fence, guard.mode);
      if (mode === null) continue;
      const push = (file: string, line?: string) =>
        hits.push({
          fence,
          guard,
          mode,
          file,
          line,
          message: describeHit(guard, fence, file, mode),
        });

      switch (guard.type) {
        case 'path': {
          const match = globMatcher(guard.glob);
          for (const file of changes.files) {
            if (match(file.path) || (file.previousPath && match(file.previousPath))) push(file.path);
          }
          break;
        }
        case 'dependency': {
          const wanted = guard.name.toLowerCase();
          for (const dep of deps) {
            if (dep.name.toLowerCase() === wanted) push(dep.file, dep.name);
          }
          break;
        }
        case 'removal':
        case 'addition': {
          const regex = compilePattern(guard.pattern);
          const match = guard.glob ? globMatcher(guard.glob) : () => true;
          for (const file of changes.files) {
            if (!match(file.path)) continue;
            const lines = guard.type === 'removal' ? file.removedLines : file.addedLines;
            const added = new Set(file.addedLines.map((l) => l.trim()));
            const line = lines.find(
              (l) =>
                regex.test(l) &&
                // A line that was only moved or re-indented was not really removed.
                !(guard.type === 'removal' && added.has(l.trim())),
            );
            if (line !== undefined) push(file.path, line.trim());
          }
          break;
        }
      }
    }
  }

  const blocked = hits.some((h) => h.mode === 'block');
  const fenceKeys = [...new Set(hits.filter((h) => h.mode !== 'clear').map((h) => h.fence.key))];
  const summary =
    hits.length === 0
      ? 'No fences touched'
      : blocked
        ? `Blocked by ${fenceKeys.join(', ')}`
        : fenceKeys.length > 0
          ? `Touches ${fenceKeys.join(', ')}`
          : 'Only touches fences that are safe to remove';
  return { hits, blocked, summary };
}
