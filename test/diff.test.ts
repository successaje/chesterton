import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addedDependencies, parseUnifiedDiff } from '../src/core/diff';

const diff = readFileSync(join(__dirname, 'fixtures/retry-removal.diff'), 'utf8');

describe('parseUnifiedDiff', () => {
  const { files } = parseUnifiedDiff(diff);

  it('finds every file', () => {
    expect(files.map((f) => [f.path, f.kind])).toEqual([
      ['src/checkout/payment-client.ts', 'modified'],
      ['package.json', 'modified'],
      ['docs/old.md', 'deleted'],
      ['src/new.ts', 'added'],
      ['src/b.ts', 'renamed'],
    ]);
  });

  it('collects added and removed lines without the +/- markers', () => {
    const client = files[0]!;
    expect(client.removedLines).toEqual([
      '  // Retry 3x with backoff. See INC-231.',
      '  return withRetry(() => provider.charge(order), { attempts: 3, backoffMs: 200 });',
    ]);
    expect(client.addedLines).toEqual(['  return provider.charge(order);']);
  });

  it('keeps the old path for renames', () => {
    expect(files[4]!.previousPath).toBe('src/a.ts');
  });

  it('handles an empty diff', () => {
    expect(parseUnifiedDiff('').files).toEqual([]);
  });
});

describe('addedDependencies', () => {
  it('finds a new npm dependency', () => {
    expect(addedDependencies(parseUnifiedDiff(diff))).toEqual([
      { name: 'mongodb', file: 'package.json', ecosystem: 'npm' },
    ]);
  });

  it('ignores version bumps of an existing dependency', () => {
    const bump = parseUnifiedDiff(
      ['diff --git a/package.json b/package.json', '--- a/package.json', '+++ b/package.json', '@@ -1 +1 @@', '-    "zod": "^3.22.0",', '+    "zod": "^3.23.0",'].join('\n'),
    );
    expect(addedDependencies(bump)).toEqual([]);
  });

  it.each([
    ['requirements.txt', 'pymongo==4.8.0', 'pymongo', 'pypi'],
    ['go.mod', '\tgo.mongodb.org/mongo-driver v1.16.0', 'go.mongodb.org/mongo-driver', 'go'],
    ['Cargo.toml', 'mongodb = "3.0"', 'mongodb', 'cargo'],
    ['Gemfile', "gem 'mongoid'", 'mongoid', 'rubygems'],
    ['pom.xml', '      <artifactId>mongodb-driver-sync</artifactId>', 'mongodb-driver-sync', 'maven'],
  ])('reads %s', (file, line, name, ecosystem) => {
    const d = parseUnifiedDiff([`diff --git a/${file} b/${file}`, `--- a/${file}`, `+++ b/${file}`, '@@ -1 +1,2 @@', `+${line}`].join('\n'));
    expect(addedDependencies(d)).toEqual([{ name, file, ecosystem }]);
  });
});
