/**
 * Minimal unified-diff parser. Bitbucket returns pull request diffs in the
 * standard `git diff` format; this turns them into a structure guards can
 * match against without caring about hunk arithmetic.
 */

export interface FileChange {
  /** Path after the change. For deletions, the path before. */
  path: string;
  /** Path before the change, when it differs (renames). */
  previousPath?: string;
  kind: 'added' | 'deleted' | 'modified' | 'renamed';
  addedLines: string[];
  removedLines: string[];
}

export interface ChangeSet {
  files: FileChange[];
}

function stripPrefix(path: string): string {
  if (path === '/dev/null') return path;
  return path.replace(/^[ab]\//, '');
}

/** Parses a unified diff (as produced by `git diff` or the Bitbucket API). */
export function parseUnifiedDiff(diff: string): ChangeSet {
  const files: FileChange[] = [];
  let current: FileChange | null = null;
  let inHunk = false;

  const lines = diff.split(/\r?\n/);
  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
      current = {
        path: match?.[2] ?? '',
        previousPath: match?.[1],
        kind: 'modified',
        addedLines: [],
        removedLines: [],
      };
      files.push(current);
      inHunk = false;
      continue;
    }
    if (!current) continue;

    if (!inHunk) {
      if (line.startsWith('new file mode')) current.kind = 'added';
      else if (line.startsWith('deleted file mode')) current.kind = 'deleted';
      else if (line.startsWith('rename from ')) current.kind = 'renamed';
      else if (line.startsWith('--- ')) {
        const from = stripPrefix(line.slice(4).trim());
        if (from !== '/dev/null') current.previousPath = from;
      } else if (line.startsWith('+++ ')) {
        const to = stripPrefix(line.slice(4).trim());
        if (to !== '/dev/null') current.path = to;
      }
    }

    if (line.startsWith('@@')) {
      inHunk = true;
      continue;
    }
    if (!inHunk) continue;

    if (line.startsWith('+')) current.addedLines.push(line.slice(1));
    else if (line.startsWith('-')) current.removedLines.push(line.slice(1));
  }

  for (const file of files) {
    if (file.kind === 'deleted' && file.previousPath) file.path = file.previousPath;
    if (file.previousPath === file.path) delete file.previousPath;
    if (file.kind === 'modified' && file.previousPath && file.previousPath !== file.path) {
      file.kind = 'renamed';
    }
  }
  return { files };
}

export interface DependencyChange {
  name: string;
  file: string;
  ecosystem: 'npm' | 'pypi' | 'go' | 'cargo' | 'rubygems' | 'maven';
}

const MANIFESTS: Array<{
  test: (path: string) => boolean;
  ecosystem: DependencyChange['ecosystem'];
  extract: (line: string) => string | null;
}> = [
  {
    // "mongodb": "^6.0.0" inside dependencies blocks
    test: (p) => p.endsWith('package.json'),
    ecosystem: 'npm',
    extract: (l) => /^\s*"(@?[\w.-]+(?:\/[\w.-]+)?)"\s*:\s*"[^"]*\d[^"]*"\s*,?\s*$/.exec(l)?.[1] ?? null,
  },
  {
    test: (p) => /(^|\/)requirements[^/]*\.txt$/.test(p),
    ecosystem: 'pypi',
    extract: (l) => /^\s*([A-Za-z0-9][\w.-]*)\s*(?:[=<>~!\[;]|$)/.exec(l)?.[1] ?? null,
  },
  {
    test: (p) => p.endsWith('go.mod'),
    ecosystem: 'go',
    extract: (l) => /^\s*(?:require\s+)?([\w.-]+\.[\w.-]+\/[\w./-]+)\s+v\d/.exec(l)?.[1] ?? null,
  },
  {
    test: (p) => p.endsWith('Cargo.toml'),
    ecosystem: 'cargo',
    extract: (l) => /^\s*([\w-]+)\s*=\s*(?:"|\{)/.exec(l)?.[1] ?? null,
  },
  {
    test: (p) => p.endsWith('Gemfile'),
    ecosystem: 'rubygems',
    extract: (l) => /^\s*gem\s+['"]([\w.-]+)['"]/.exec(l)?.[1] ?? null,
  },
  {
    test: (p) => p.endsWith('pom.xml'),
    ecosystem: 'maven',
    extract: (l) => /<artifactId>\s*([\w.-]+)\s*<\/artifactId>/.exec(l)?.[1] ?? null,
  },
];

const NOT_DEPENDENCIES = new Set(['name', 'version', 'description', 'main', 'license', 'node', 'npm', 'type']);

/** Finds dependencies a change adds, across common package manifests. */
export function addedDependencies(changes: ChangeSet): DependencyChange[] {
  const out: DependencyChange[] = [];
  for (const file of changes.files) {
    const manifest = MANIFESTS.find((m) => m.test(file.path));
    if (!manifest) continue;
    const removed = new Set(
      file.removedLines.map((l) => manifest.extract(l)).filter((n): n is string => !!n),
    );
    for (const line of file.addedLines) {
      const name = manifest.extract(line);
      if (!name || removed.has(name) || NOT_DEPENDENCIES.has(name)) continue;
      out.push({ name, file: file.path, ecosystem: manifest.ecosystem });
    }
  }
  return out;
}
